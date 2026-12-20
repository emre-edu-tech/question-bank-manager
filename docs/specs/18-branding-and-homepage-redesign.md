# Step 18 — Branding & Homepage Redesign: "Bilişim Kahramanları"

**Context:** builds on `17-admin-student-management.md`. Pure presentation work — **no schema change, no route/auth/gameplay logic change** (one read-only query added to `index()`). Motivation: the app is presented at a school science fair (TÜBİTAK 4006 "Oyun ve Oyunlaştırma"), but the current branding undersells it: the name `BilişimTest` sounds like an exam, the logo (`app/static/img/logo.svg`) is a generic document icon, the homepage is a headline + 3 emoji cards with **no image**, and its copy still says *"sonuçlar saklanmaz"* — false since Step 08. There is also no way from the public header to reach the admin login short of typing `/admin/login`.

**Decisions locked before writing this spec** (do not relitigate during implementation):

- **Name:** `Bilişim Kahramanları` — tagline *"Oyna, Seviye Atla, Efsane Ol!"*. (Chosen over the gamier `KodKahraman`/`XP Macerası` because the TÜBİTAK jury and parents get the ICT link instantly; `Kahraman` still matches the Çaylak→Efsane level ladder.)
- **Logo:** hero-shield mark containing `</>` code brackets + a gold star (see Task 2).
- **Homepage scope:** full fair landing page (hero art, how-to-play, gamification showcase, live quiz preview, jury box, footer).
- **Admin entry:** admin-aware header button (see Task 4).
- **Imagery:** locally drawn SVG assets under `app/static/img/` only — no generated raster images, no hotlinked/stock photos, no external requests (the fair environment may be offline, same ethos as Step 16).

**Goal:** a student-facing brand a middle-schooler wants to open at a fair stand, a homepage that *shows* the game (lives, XP, levels, badges) instead of describing a test, and a one-click `Yönetici Girişi` in the header.

## Tasks

1. **Rename `BilişimTest` → `Bilişim Kahramanları` in all live templates** (page `<title>`s follow the existing `"{Page} - {Brand}"` pattern; default base title becomes `Bilişim Kahramanları - Ortaokul Bilişim Quizleri`). Files containing the old name today:
   - `app/templates/base.html` (default title, header wordmark)
   - `app/templates/public/`: `index.html`, `quizzes.html`, `quiz_detail.html`, `identify.html`, `history.html`, `profile.html`, `badges.html`, `leaderboard.html`, `404.html`, `500.html`
   - `app/templates/auth/login.html` (title + eyebrow wordmark)
   - `app/templates/admin/`: `dashboard.html` (title + eyebrow), `topics_list.html`, `topic_form.html`, `questions_list.html`, `question_form.html`, `quizzes_list.html`, `quiz_form.html`, `students_list.html`, `student_detail.html`, `cleanup.html`
   - `app/static/img/logo.svg` (`aria-label`)
   - Historical spec files (`01-…`, `03-…`) are **not** rewritten — they describe the app as built then. Note the rename in `00-overview.md` (Task 8).
   - The header wordmark may be two-tone (e.g. `Bilişim` in `text-gray-900`, `Kahramanları` in `text-blue-600`) — keep it a single link to `public.index`.

2. **New logo — shield + code + star** (replace `app/static/img/logo.svg`, same path so the favicon link in `base.html` needs no change):
   - `viewBox="0 0 64 64"`, **transparent background** (the old document-on-squircle is gone).
   - A shield centered in the canvas (roughly x 12–52, y 8–56, pointed bottom), filled with the existing brand gradient (`#2563eb` → `#7c3aed`, keep a gradient id such as `bk-shield`).
   - White `</>` in the shield drawn as **strokes, not `<text>`** (no font dependence): left chevron, diagonal slash, right chevron, `stroke-width` 5–6, round caps/joins. Legible at 16 px favicon size is the hard requirement — if the glyphs get muddy, simplify (bolder strokes, larger glyphs) rather than adding detail.
   - One five-pointed gold star (`#fbbf24`, amber-400) overlapping the shield's top-right edge (XP/achievement cue), with a thin white stroke so it survives the gradient edge.
   - `role="img"` + `aria-label="Bilişim Kahramanları logosu"` retained.

3. **Hero mascot artwork** — new file `app/static/img/hero-mascot.svg`:
   - Larger companion illustration in the same palette (blue/violet gradient, amber star, at most one sparing accent such as a red cape): a friendly hero/robot character whose torso is the Task 2 shield motif (`</>` on the chest), antenna topped with the gold star, simple smiling face, one arm raised. `viewBox` around `0 0 360 300`, transparent background, **no text elements**, hand-written SVG kept small (aim < ~15 KB).
   - Referenced only from the homepage hero (Task 6) with a descriptive `alt`; not used as the header logo or favicon.

4. **Header: admin-aware `Yönetici Girişi`** (`app/templates/base.html`) — the header currently ignores `session['is_admin']` entirely; that changes:
   - Not logged in as admin → a pill button at the far right of the nav: `🔐 Yönetici Girişi` → `url_for('auth.login')`, styled distinctly from the text links (e.g. `rounded-xl border-2 border-gray-800 px-4 py-2 text-sm font-bold text-gray-800 hover:bg-gray-800 hover:text-white`) so students don't confuse it with student entry (*Oyuna Başla* = nickname only, no password).
   - Logged in as admin (`session.get('is_admin')`) → the pill swaps to two links: `Yönetim Paneli` → `url_for('admin.dashboard')` and `Yönetici Çıkışı` → `url_for('auth.logout')`. The distinct label matters: a browser can hold both a student session and an admin session (teacher testing at the stand), and the existing student `👋 Çıkış` (`public.exit_student`) must not be confusable with admin logout.
   - Student links (`Geçmişim`, `Konu İlerlemem`, `Rozetlerim`, `👋 Çıkış`) keep their current conditions and order; the admin item comes last.
   - The name is longer than the old wordmark — allow wrapping: add `flex-wrap` to the header container and the `nav`, and drop the wordmark to `text-base sm:text-xl`, logo `h-8 w-8 sm:h-10 sm:w-10`. No hamburger JS in this step.
   - No auth logic changes: the link is discoverability only; `login_required` still guards every admin route.

5. **Footer** (new, in `base.html` after `</main>`, so it appears on public *and* admin pages):
   - A `border-t bg-white` strip: small logo + `Bilişim Kahramanları` wordmark on the left; links `Quizler`, `Liderlik Tablosu`, and the same admin-aware item as Task 4 on the right (`Yönetici Girişi` when logged out, `Yönetim Paneli` when admin).
   - One muted line: `TÜBİTAK 4006 — Oyun ve Oyunlaştırma projesi` (no dynamic year — there is no `now` in the template context and this step adds no context processor).
   - ⚠️ Every class used must exist in the rebuilt Tailwind output (Task 9).

6. **Homepage redesign** (`app/templates/public/index.html` — full rewrite, sections top to bottom; all copy Turkish):
   1. **Hero** — a `rounded-3xl bg-gradient-to-br from-blue-700 via-blue-600 to-violet-600 text-white shadow-lg` panel, `grid lg:grid-cols-2` on large screens, stacked on mobile:
      - Left: eyebrow `BİLİŞİM KAHRAMANLARI • TÜBİTAK 4006`, H1 `Oyna, Seviye Atla, Efsane Ol!`, sub-paragraph *"Bilişim konularını eğlenceli quizlerle öğren: 3 canın var, doğru cevapla XP kazan, hız bonusunu kap, rozetleri topla ve liderlik tablosunda zirveye çık."*
      - CTAs: primary (amber, dark text) `🎮 Oyuna Başla` → `url_for('public.identify_student')` (note: `/play`, not `/quizzes` — quiz pages already bounce anonymous visitors there, so send them directly); secondary (white outline) `Quizlere Göz At` → `public.quiz_list`; quiet text link `🏆 Liderlik Tablosu` → `public.leaderboard`.
      - Microcopy under the CTAs replaces the stale *"Kayıt gerekmez, sonuçlar saklanmaz"*: `Takma adınla hemen başla — şifre gerekmez.`
      - Feature chips row: `❤️ 3 Can` · `⚡ Hız Bonusu` · `⭐ XP ve Seviye` · `🏅 Rozetler`.
      - Right: `hero-mascot.svg` (`<img>`, descriptive `alt`, **no** `loading="lazy"` — it's above the fold) plus a static mock quiz card built in HTML/Tailwind (white card, dark text): `Örnek Soru` label, `❤️❤️❤️`, the sample question *"Hangisi bir girdi birimidir?"* with choices A `Monitör` / B `Klavye` (B styled as the selected/correct one, e.g. `border-green-500 bg-green-50`), and a mini XP bar (`Seviye 1 — Çaylak`, inner fill `style="width: 30%"`). Floating `+10 XP ⚡` / `🏅 İlk Adım` badges are optional decoration — if used, `hidden sm:flex` so mobile never clips. The mock is illustrative homepage content; the *"no `correct_choice` in quiz page"* rule is untouched (this is not the quiz page).
   2. **Nasıl Oynanır?** — 4 step cards (white, `rounded-2xl shadow`, simple inline-SVG icons — user, lightning bolt, star, trophy — or the existing large-emoji style; keep one consistent choice): `1. Takma adını yaz` (*"Şifresiz: takma adın ve sınıf kodun yeterli."*) → `2. Soruyu cevapla` (*"Bir şıkka dokun, cevabın anında kontrol edilsin. Her soru 20 saniye!"*) → `3. XP kazan` (*"Doğru cevap +10 XP. Hızlıysan ekstra hız bonusu!"*) → `4. Seviye atla` (*"Çaylak'tan Efsane'ye yüksel, rozetleri ve liderlik sırasını kap."*)
   3. **Oyun Özellikleri** — 3–4 cards whose numbers must match the backend (`app/gamification.py`):
      - `❤️ 3 Canın Var` — wrong answers cost a life; run out and it's game over.
      - `⚡ Hız Bonusu` — correct within 10 s earns +5 XP extra, within 20 s earns +2.
      - `🎚️ 5 Seviye` — static ladder Çaylak (0) → Kaşif (50) → Uzman (150) → Usta (300) → Efsane (500 XP), rendered as a labeled progress bar (`style="width: X%"` fills as in Step 15).
      - `🏅 Rozetler` — name the real seeded badges as examples: `İlk Adım`, `Tam İsabet`, `Şimşek Hızında`, `Maratoncu`, `Kayıpsız Zafer`, `Zirvede Efsane` (from `BADGES` in `app/seed.py` — do not invent names).
   4. **Quiz preview** — `Öne Çıkan Quizler` heading; if `quizzes_preview` is non-empty render up to 3 cards reusing the `quizzes.html` card pattern (title, `{{ quiz.quiz_questions|length }} soru`, `Teste Başla →` → `public.quiz_detail` with the slug; the existing `@student_required` redirect to `/play` handles anonymous visitors). If the list is empty, **hide the whole section** (no empty-state box on the homepage). Trailing link: `Tüm Quizler →`.
   5. **Bu Proje Nedir?** (jury/teacher box) — short heading + 2–3 sentences: a TÜBİTAK 4006 "Oyun ve Oyunlaştırma" project where middle-school ICT topics become gamified quizzes (instant feedback with explanations, per-topic progress on `/profile`, XP/badges/leaderboard motivation; teachers author questions in the admin panel). One closing line pointing teachers to the header's `Yönetici Girişi` button — no second login button duplicate of Task 4.
   - Accessibility/responsive: white text only on the blue-700+ gradient (contrast), every `<img>` gets `alt`, headings form a sane outline (one `h1`), the page must not overflow horizontally at ~375 px (hero stacks, mock card below mascot in flow, header wraps per Task 4). **No new JS** on this page.

7. **Homepage data** (`index()` in `app/public/routes.py` — the only backend change):
   ```python
   @bp.route("/")
   def index():
       quizzes_preview = (
           Quiz.query.order_by(Quiz.created_at.desc(), Quiz.id.desc()).limit(3).all()
       )
       return render_template("public/index.html", quizzes_preview=quizzes_preview)
   ```

8. **Docs** — update `README.md` (title + intro paragraph: new name, gamified quizzes with XP/lives/badges — its "nothing persisted" description is likewise stale since Step 08) and `docs/specs/00-overview.md` (add Step 18 to the build order, note the current brand name; no route-map change — `GET /` already exists).

9. **Build step** — ⚠️ per `AGENTS.md`: run `npm run build:css` and include the rebuilt `app/static/dist/output.css` (gradient/amber/responsive classes will be new). Any class assembled in Python/JS strings would be purged — this step uses none, but verify the new classes actually appear in `output.css`.

## Acceptance criteria

- `grep -r "BilişimTest" app/templates app/static/img README.md` returns no hits (historical files under `docs/specs/` excluded); every page `<title>` shows the new brand.
- The shield logo renders recognizably at header size (32–40 px) and as a 16 px favicon (`</>` + star still distinguishable); the header wordmark reads `Bilişim Kahramanları`.
- Logged-out header/footer show `🔐 Yönetici Girişi` linking to `/admin/login`; after admin login they instead show `Yönetim Paneli` → `/admin` and `Yönetici Çıkışı`, with **no** `Yönetici Girişi` link anywhere. Student session links and `👋 Çıkış` behave exactly as before, including when both sessions coexist.
- Homepage hero shows the mascot image (no 404 in DevTools Network) and the mock quiz card; no external requests are made (all imagery local); the stale *"sonuçlar saklanmaz"* copy is gone.
- Numbers on the page match the backend: 3 lives, +10 XP per correct answer, +5/+2 speed bonuses at 10 s/20 s, level names/thresholds 0/50/150/300/500, and the six real badge names.
- With quizzes in the DB the preview shows the 3 most recent with correct question counts and working links; with an empty DB the homepage renders without the section and without errors.
- At ~375 px width the header wraps cleanly and the hero stacks (mascot, then mock card) with no horizontal scroll.
- `npm run build:css` was run and the committed `output.css` contains the new gradient/amber/layout classes; no quiz/gameplay/auth behavior changed (spot-check: play one quiz end-to-end, admin CRUD still reachable only after login).
