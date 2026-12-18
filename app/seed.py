from app.extensions import db
from app.models import Badge, Question, Quiz, QuizQuestion, Topic

BADGES = [
    ("ilk-adim", "İlk Adım", "İlk quiz denemeni tamamla."),
    ("mukemmel-skor", "Tam İsabet", "Bir quizdeki tüm soruları doğru cevapla."),
    ("hiz-ustasi", "Şimşek Hızında", "Aynı denemede en az 3 soruda hız bonusu kazanarak doğru cevapla."),
    ("azimli", "Maratoncu", "Toplam 5 quiz tamamla."),
    ("hayatta-kalan", "Kayıpsız Zafer", "Bir quizi hiç can kaybetmeden tamamla."),
    ("seviye-5", "Zirvede Efsane", "500 deneyim puanına ulaşıp en üst seviye olan Efsane’ye yüksel."),
]


def seed_badges():
    """Adds any badge codes that are missing and syncs the name/description
    of existing badges by code. Safe to run repeatedly: re-running updates
    wording in place without creating duplicates or changing badge ids, so
    already-earned StudentBadge rows stay intact."""
    existing = {badge.code: badge for badge in db.session.query(Badge).all()}
    added = 0
    for code, name, description in BADGES:
        badge = existing.get(code)
        if badge is None:
            db.session.add(Badge(code=code, name=name, description=description))
            added += 1
        elif badge.name != name or badge.description != description:
            badge.name = name
            badge.description = description
    return added


def register_seed_command(app):
    @app.cli.command("seed-db")
    def seed_db():
        seed_badges()
        db.session.commit()

        if Topic.query.count() > 0:
            print("Database already seeded, nothing to do.")
            return

        donanim = Topic(name="Bilgisayar Donanımı")
        guvenlik = Topic(name="İnternet ve Ağ Güvenliği")
        yazilim = Topic(name="Yazılım ve Uygulamalar")
        db.session.add_all([donanim, guvenlik, yazilim])
        db.session.flush()

        questions = [
            Question(
                topic_id=donanim.id,
                text="Aşağıdakilerden hangisi bir girdi (input) birimidir?",
                image_path=None,
                choice_a="Monitör",
                choice_b="Klavye",
                choice_c="Yazıcı",
                choice_d="Hoparlör",
                correct_choice="B",
                explanation="Çünkü klavye, bilgisayara harf ve komut gönderen bir girdi birimidir; monitör, yazıcı ve hoparlör ise çıktı verir.",
            ),
            Question(
                topic_id=donanim.id,
                text="Bilgisayarın tüm işlemlerini yöneten ve 'beyni' olarak bilinen donanım birimi hangisidir?",
                image_path="uploads/questions/ornek-islemci.png",
                choice_a="Sabit disk",
                choice_b="RAM",
                choice_c="İşlemci (CPU)",
                choice_d="Ekran kartı",
                correct_choice="C",
                explanation="Çünkü işlemci (CPU), tüm hesaplamaları yapan ve komutları yürüten ana birimdir.",
            ),
            Question(
                topic_id=donanim.id,
                text="Aşağıdakilerden hangisi bir çıktı (output) birimidir?",
                image_path=None,
                choice_a="Fare",
                choice_b="Tarayıcı",
                choice_c="Mikrofon",
                choice_d="Yazıcı",
                correct_choice="D",
                explanation="Çünkü yazıcı, bilgisayardaki bilgiyi kâğıda aktaran bir çıktı birimidir; fare, tarayıcı ve mikrofon girdi sağlar.",
            ),
            Question(
                topic_id=guvenlik.id,
                text="Güçlü bir parola oluştururken aşağıdakilerden hangisine dikkat edilmelidir?",
                image_path=None,
                choice_a="Sadece küçük harf kullanmak",
                choice_b="Harf, rakam ve sembol karışımı kullanmak",
                choice_c="Doğum tarihini kullanmak",
                choice_d="İsmini parola olarak kullanmak",
                correct_choice="B",
                explanation="Çünkü harf, rakam ve sembol karışımı parolanın tahmin edilmesini çok zorlaştırır.",
            ),
            Question(
                topic_id=guvenlik.id,
                text="Tanımadığın birinden gelen ve kişisel bilgilerini isteyen e-postaya ne yapılmalıdır?",
                image_path=None,
                choice_a="Hemen cevap verilmeli",
                choice_b="İçindeki bağlantıya tıklanmalı",
                choice_c="Bir büyüğe danışılmalı ve silinmeli",
                choice_d="Arkadaşlara iletilmeli",
                correct_choice="C",
                explanation="Çünkü böyle e-postalar genellikle dolandırıcılık amaçlıdır; kişisel bilgi paylaşmadan önce bir büyüğe danışmak en güvenlisidir.",
            ),
            Question(
                topic_id=guvenlik.id,
                text="Aşağıdakilerden hangisi güvenli internet kullanımı için doğrudur?",
                image_path=None,
                choice_a="Bilinmeyen bağlantılara tıklamak",
                choice_b="Şifreleri kimseyle paylaşmamak",
                choice_c="Her sitede aynı basit şifreyi kullanmak",
                choice_d="Kişisel fotoğrafları herkese açık paylaşmak",
                correct_choice="B",
                explanation="Çünkü şifrelerini kimseyle paylaşmamak, hesaplarının başkaları tarafından açılmasını önler.",
            ),
            Question(
                topic_id=yazilim.id,
                text="Aşağıdakilerden hangisi bir işletim sistemidir?",
                image_path=None,
                choice_a="Google Chrome",
                choice_b="Microsoft Word",
                choice_c="Windows",
                choice_d="Paint",
                correct_choice="C",
                explanation="Çünkü Windows, bilgisayarın donanımını yöneten ve diğer uygulamaların üzerinde çalıştığı bir işletim sistemidir.",
            ),
            Question(
                topic_id=yazilim.id,
                text="Metin yazmak ve düzenlemek için kullanılan uygulamaya ne ad verilir?",
                image_path=None,
                choice_a="Kelime işlemci",
                choice_b="Hesap tablosu",
                choice_c="Sunu programı",
                choice_d="Web tarayıcısı",
                correct_choice="A",
                explanation="Çünkü metin yazmak ve düzenlemek için kullanılan uygulamalara kelime işlemci denir.",
            ),
            Question(
                topic_id=yazilim.id,
                text="Aşağıdakilerden hangisi bir web tarayıcısıdır?",
                image_path=None,
                choice_a="Windows",
                choice_b="Android",
                choice_c="Firefox",
                choice_d="Excel",
                correct_choice="C",
                explanation="Çünkü Firefox, internet sayfalarını görüntülemek için kullanılan bir web tarayıcısıdır.",
            ),
        ]
        db.session.add_all(questions)
        db.session.flush()

        quiz = Quiz(title="Örnek Quiz", slug="ornek-quiz")
        db.session.add(quiz)
        db.session.flush()

        ordered_questions = [
            questions[0],
            questions[3],
            questions[6],
            questions[1],
            questions[4],
            questions[7],
        ]
        for position, question in enumerate(ordered_questions, start=1):
            db.session.add(
                QuizQuestion(
                    quiz_id=quiz.id,
                    question_id=question.id,
                    order=position,
                )
            )

        db.session.commit()
        print("Seed data inserted.")
