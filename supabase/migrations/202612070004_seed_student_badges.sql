insert into public.badges (slug, name, description, icon, points)
values
  ('perfect-attendance', 'حضور منظم', 'ثبت حضور کامل در بازه تعیین‌شده', 'calendar-check', 30),
  ('homework-hero', 'قهرمان تکالیف', 'تحویل به‌موقع تکالیف تعیین‌شده', 'book-open-check', 20),
  ('grade-improvement', 'پیشرفت تحصیلی', 'بهبود عملکرد در ارزیابی‌های درسی', 'trending-up', 40),
  ('class-helper', 'یار کلاس', 'همکاری مثبت و مؤثر در کلاس', 'users', 15),
  ('learning-streak', 'پشتکار آموزشی', 'تداوم در انجام فعالیت‌های یادگیری', 'flame', 25)
on conflict (slug) do nothing;
