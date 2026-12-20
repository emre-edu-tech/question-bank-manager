from datetime import datetime
from functools import wraps

from flask import flash, jsonify, redirect, render_template, request, session, url_for

from app.extensions import db
from app.gamification import (
    STARTING_LIVES,
    XP_PER_CORRECT_ANSWER,
    calculate_level,
    calculate_speed_bonus,
    check_and_award_badges,
)
from app.models import (
    Badge,
    Question,
    Quiz,
    QuizAttempt,
    QuizAttemptAnswer,
    QuizQuestion,
    Student,
    Topic,
)
from app.public import bp


def student_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        student_id = session.get('student_id')
        if not student_id:
            return redirect(url_for('public.identify_student', next=request.path))
        if Student.query.get(student_id) is None:
            session.pop('student_id', None)
            return redirect(url_for('public.identify_student', next=request.path))
        return view(*args, **kwargs)
    return wrapped


@bp.route("/")
def index():
    quizzes_preview = (
        Quiz.query.order_by(Quiz.created_at.desc(), Quiz.id.desc()).limit(3).all()
    )
    return render_template("public/index.html", quizzes_preview=quizzes_preview)


@bp.route("/quizzes")
def quiz_list():
    quizzes = Quiz.query.order_by(Quiz.id).all()
    return render_template("public/quizzes.html", quizzes=quizzes)


@bp.route('/play', methods=['GET', 'POST'])
def identify_student():
    if request.method == 'POST':
        nickname = request.form.get('nickname', '').strip()
        class_code = request.form.get('class_code', '').strip().upper()
        if not nickname or not class_code:
            flash('Lütfen takma adını ve sınıf kodunu gir.')
            return render_template('public/identify.html')

        student = Student.query.filter_by(nickname=nickname, class_code=class_code).first()
        if not student:
            student = Student(nickname=nickname, class_code=class_code)
            db.session.add(student)
            db.session.commit()

        session['student_id'] = student.id
        next_url = request.args.get('next') or url_for('public.quiz_list')
        return redirect(next_url)

    return render_template('public/identify.html')


@bp.route("/exit")
def exit_student():
    session.pop("student_id", None)
    return redirect(url_for("public.identify_student"))


@bp.route("/my-history")
@student_required
def my_history():
    student = Student.query.get(session['student_id'])
    attempts = (
        QuizAttempt.query.filter_by(student_id=session['student_id'])
        .order_by(QuizAttempt.id.desc())
        .all()
    )
    level_number, level_name = calculate_level(student.total_xp)
    return render_template(
        "public/history.html",
        attempts=attempts,
        student=student,
        level_number=level_number,
        level_name=level_name,
    )


@bp.route("/my-badges")
@student_required
def my_badges():
    student = Student.query.get(session['student_id'])
    earned = {sb.badge_id: sb for sb in student.student_badges}
    badges = Badge.query.order_by(Badge.id).all()
    return render_template("public/badges.html", badges=badges, earned=earned)


@bp.route("/profile")
@student_required
def profile():
    student = Student.query.get_or_404(session['student_id'])
    level_number, level_name = calculate_level(student.total_xp)

    completed_attempts = QuizAttempt.query.filter_by(
        student_id=student.id, completed=True
    ).count()

    answered_total, correct_total = (
        db.session.query(
            db.func.count(QuizAttemptAnswer.id),
            db.func.coalesce(
                db.func.sum(
                    db.case((QuizAttemptAnswer.is_correct.is_(True), 1), else_=0)
                ),
                0,
            ),
        )
        .join(QuizAttempt, QuizAttempt.id == QuizAttemptAnswer.attempt_id)
        .filter(
            QuizAttempt.student_id == student.id,
            QuizAttempt.completed.is_(True),
        )
        .one()
    )

    rows = (
        db.session.query(
            Topic.id,
            Topic.name,
            db.func.count(QuizAttemptAnswer.id).label("answered"),
            db.func.sum(
                db.case((QuizAttemptAnswer.is_correct.is_(True), 1), else_=0)
            ).label("correct"),
        )
        .join(Question, Question.topic_id == Topic.id)
        .join(QuizAttemptAnswer, QuizAttemptAnswer.question_id == Question.id)
        .join(QuizAttempt, QuizAttempt.id == QuizAttemptAnswer.attempt_id)
        .filter(
            QuizAttempt.student_id == student.id,
            QuizAttempt.completed.is_(True),  # only finished attempts count
        )
        .group_by(Topic.id, Topic.name)
        .order_by(Topic.name)
        .all()
    )

    topics = []
    for topic_id, topic_name, answered, correct in rows:
        correct = correct or 0
        accuracy = round(correct / answered * 100) if answered else 0
        topics.append({
            "id": topic_id,
            "name": topic_name,
            "answered": answered,
            "correct": correct,
            "accuracy": accuracy,
        })

    overall_accuracy = (
        round(correct_total / answered_total * 100) if answered_total else 0
    )

    return render_template(
        "public/profile.html",
        student=student,
        level_number=level_number,
        level_name=level_name,
        completed_attempts=completed_attempts,
        answered_total=answered_total,
        correct_total=correct_total,
        overall_accuracy=overall_accuracy,
        badge_count=len(student.student_badges),
        topics=topics,
    )


@bp.route('/leaderboard')
def leaderboard():
    class_code = request.args.get('class_code', '').strip().upper() or None

    query = Student.query
    if class_code:
        query = query.filter_by(class_code=class_code)

    students = query.order_by(Student.total_xp.desc()).limit(50).all()

    rows = []
    for rank, student in enumerate(students, start=1):
        level_number, level_name = calculate_level(student.total_xp)
        badge_count = len(student.student_badges)
        rows.append({
            "rank": rank,
            "nickname": student.nickname,
            "class_code": student.class_code,
            "total_xp": student.total_xp,
            "level_name": level_name,
            "badge_count": badge_count,
        })

    return render_template('public/leaderboard.html', rows=rows, class_code_filter=class_code)


def _get_quiz_or_404(slug):
    return Quiz.query.filter_by(slug=slug).first()


@bp.route("/quizzes/<slug>")
@student_required
def quiz_detail(slug):
    quiz = _get_quiz_or_404(slug)
    if quiz is None:
        return render_template("public/404.html"), 404
    quiz_questions = (
        QuizQuestion.query.filter_by(quiz_id=quiz.id)
        .order_by(QuizQuestion.order)
        .all()
    )
    return render_template(
        "public/quiz_detail.html", quiz=quiz, quiz_questions=quiz_questions
    )


@bp.route('/quizzes/<slug>/start', methods=['POST'])
@student_required
def start_attempt(slug):
    quiz = Quiz.query.filter_by(slug=slug).first_or_404()
    attempt = QuizAttempt(
        student_id=session['student_id'],
        quiz_id=quiz.id,
        total_questions=len(quiz.quiz_questions),
        lives_remaining=STARTING_LIVES,
        completed=False,
    )
    db.session.add(attempt)
    db.session.commit()
    return jsonify({"attempt_id": attempt.id, "lives_remaining": attempt.lives_remaining})


@bp.route('/quizzes/<slug>/answer', methods=['POST'])
@student_required
def answer_question(slug):
    data = request.get_json()
    attempt = QuizAttempt.query.get_or_404(data['attempt_id'])
    student = Student.query.get(session['student_id'])
    if student is None:
        session.pop('student_id', None)
        return redirect(url_for('public.identify_student', next=request.path))

    if attempt.student_id != session['student_id'] or attempt.completed:
        return jsonify({"error": "invalid attempt"}), 400

    question = Question.query.get_or_404(data['question_id'])
    selected = data.get('selected_choice')
    is_correct = (selected == question.correct_choice)

    time_taken = data.get('time_taken_seconds')
    xp_awarded = 0
    speed_bonus = 0

    if is_correct:
        xp_awarded = XP_PER_CORRECT_ANSWER
        if time_taken is not None:
            speed_bonus = calculate_speed_bonus(time_taken)
            xp_awarded += speed_bonus

    answer = QuizAttemptAnswer(
        attempt_id=attempt.id,
        question_id=question.id,
        selected_choice=selected,
        is_correct=is_correct,
        time_taken_seconds=time_taken,
        xp_awarded=xp_awarded,
    )
    db.session.add(answer)

    if is_correct:
        attempt.score += 1
        attempt.xp_earned += xp_awarded
    else:
        attempt.lives_remaining -= 1

    game_over = attempt.lives_remaining <= 0
    if game_over:
        attempt.completed = True
        attempt.completed_at = datetime.utcnow()

    db.session.commit()

    # Level-up detection uses "effective XP": total_xp is only credited at
    # /finish (idempotency guard), so mid-quiz leveling must count this
    # attempt's running XP too (xp_earned already includes xp_awarded).
    effective_xp_before = student.total_xp + attempt.xp_earned - xp_awarded
    effective_xp_after = student.total_xp + attempt.xp_earned
    old_level = calculate_level(effective_xp_before)
    new_level = calculate_level(effective_xp_after)

    return jsonify({
        "is_correct": is_correct,
        "correct_choice": question.correct_choice,
        "explanation": question.explanation,  # null when the question has none
        "lives_remaining": attempt.lives_remaining,
        "xp_awarded": xp_awarded,
        "speed_bonus": speed_bonus,
        "game_over": game_over,
        "level_number": new_level[0],
        "level_name": new_level[1],
        "level_up": new_level[0] > old_level[0],
    })


@bp.route('/quizzes/<slug>/finish', methods=['POST'])
@student_required
def finish_attempt(slug):
    data = request.get_json()
    attempt = QuizAttempt.query.get_or_404(data['attempt_id'])
    student = Student.query.get(session['student_id'])
    if student is None:
        session.pop('student_id', None)
        return redirect(url_for('public.identify_student', next=request.path))

    if attempt.student_id != session['student_id']:
        return jsonify({"error": "invalid attempt"}), 400

    if not attempt.completed:
        attempt.completed = True
        attempt.completed_at = datetime.utcnow()

    # Idempotency guard: /finish may be retried (double-click, auto-finish
    # racing the last answer). Credit this attempt's XP exactly once per
    # browser session without adding new schema.
    credited = session.get('credited_attempts', [])
    if attempt.id not in credited:
        student.total_xp += attempt.xp_earned
        credited.append(attempt.id)
        session['credited_attempts'] = credited
    db.session.commit()

    level_number, level_name = calculate_level(student.total_xp)

    newly_awarded = check_and_award_badges(student, attempt)
    db.session.commit()

    answers = (
        QuizAttemptAnswer.query.filter_by(attempt_id=attempt.id)
        .order_by(QuizAttemptAnswer.id)
        .all()
    )
    answered_question_ids = {a.question_id for a in answers}
    # Unanswered questions (game over) have no answer rows; synthesize their
    # review entries so the review covers every question in the quiz.
    unanswered = [
        qq.question
        for qq in attempt.quiz.quiz_questions
        if qq.question_id not in answered_question_ids
    ]

    return jsonify({
        "score": attempt.score,
        "total": attempt.total_questions,
        "xp_earned": attempt.xp_earned,
        "total_xp": student.total_xp,
        "level_number": level_number,
        "level_name": level_name,
        "lives_remaining": attempt.lives_remaining,
        "new_badges": [
            {"code": b.code, "name": b.name, "description": b.description}
            for b in newly_awarded
        ],
        "review": [
            {
                "question_id": a.question_id,
                "question_text": a.question.text,
                "selected_choice": a.selected_choice,   # may be null (game over)
                "correct_choice": a.question.correct_choice,
                "is_correct": a.is_correct,
                "explanation": a.question.explanation,
            }
            for a in answers
        ] + [
            {
                "question_id": q.id,
                "question_text": q.text,
                "selected_choice": None,  # never shown as "chosen"
                "correct_choice": q.correct_choice,
                "is_correct": False,
                "explanation": q.explanation,
            }
            for q in unanswered
        ],
    })
