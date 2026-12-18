#!/usr/bin/env python3
"""Демо-медиа для уроков: короткие видео-слайды (assets/video/*.mp4) и PDF-материалы (assets/lesson-files/*.pdf).

Нужны Python 3, Pillow, imageio-ffmpeg и pymupdf:
    pip install pillow imageio-ffmpeg pymupdf
    python3 scripts/make_media.py
В реальной школе сюда кладутся настоящие записи уроков, или видео загружается через админку.
"""
import os
import subprocess
import sys

import fitz  # pymupdf
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_R = os.path.join(ROOT, 'assets/fonts/Onest-Regular.ttf')
FONT_B = os.path.join(ROOT, 'assets/fonts/Onest-Bold.ttf')
W, H, FPS = 1280, 720, 10

COURSES = {
    'photo': ('Мобильная фотография', '#f0643c'),
    'figma': ('Figma с нуля', '#7c5cff'),
    'excel': ('Excel для работы', '#1f9d6b'),
    'ai': ('Нейросети для работы', '#2f6bff'),
    'english': ('Английский для путешествий', '#e3a008'),
}

VIDEOS = {
    'photo-1': ('Как работает камера телефона', ['Матрица и объектив: почему важен свет', 'Фокус и экспозиция: нажмите и удерживайте', 'Сетка 3×3 и горизонт', 'Протирайте объектив перед съёмкой']),
    'photo-2': ('Свет: главный инструмент фотографа', ['Мягкий свет из окна', 'Золотой час и пасмурный день', 'Контровой и боковой свет', 'Отражатель из листа бумаги']),
    'photo-4': ('Ночная и контровая съёмка', ['Ночной режим и штатив', 'Экспозиция по светлым участкам', 'Силуэты на закате', 'Шум: как его избежать']),
    'photo-7': ('Предметная съёмка', ['Фон и простая композиция', 'Свет сбоку и отражатель', 'Серия кадров для карточки товара', 'Чек-лист перед публикацией']),
    'figma-1': ('Знакомство с Figma', ['Файлы, страницы и фреймы', 'Панель слоёв и свойств', 'Фигуры, текст и группы', 'Горячие клавиши на каждый день']),
    'figma-3': ('Типографика и цвет', ['Шрифтовая пара и шкала размеров', 'Межстрочный интервал 1,4–1,6', 'Палитра: основной, акцент, нейтральные', 'Контраст для доступности']),
    'excel-1': ('Интерфейс и быстрые приёмы', ['Лента, строка формул, имя ячейки', 'Ctrl + стрелки и Ctrl + Shift', 'Автозаполнение и мгновенное заполнение', 'Закрепление областей']),
    'excel-4': ('ВПР, ИНДЕКС и ПОИСКПОЗ', ['ВПР: искомое, таблица, столбец, 0', 'Почему ВПР ломается', 'ИНДЕКС + ПОИСКПОЗ в любую сторону', 'ПРОСМОТРX в новых версиях']),
    'ai-1': ('Как устроены языковые модели', ['Модель предсказывает следующее слово', 'Контекст и длина ответа', 'Почему модель ошибается', 'Проверяйте факты и цифры']),
    'english-1': ('Аэропорт и регистрация', ['Check-in, boarding pass, gate', 'Could I have a window seat, please?', 'Is this flight on time?', 'Baggage drop и hand luggage']),
}


def hex2rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def font(path, size):
    return ImageFont.truetype(path, size)


def steps_logo(d, x, y, s, color):
    # логотип «три ступени»
    d.rounded_rectangle([x, y, x + s, y + s], radius=int(s * 0.28), fill=color)
    u = s / 34
    for (x0, y0, x1, y1) in [(8, 20.5, 26, 25), (12.5, 15, 26, 19.5), (17, 9, 26, 13.5)]:
        d.rectangle([x + x0 * u, y + y0 * u, x + x1 * u, y + y1 * u], fill='white')


def render_video(key, title, bullets):
    course_key = key.split('-')[0]
    course, color = COURSES[course_key]
    rgb = hex2rgb(color)
    per = 5.0  # секунд на слайд
    slides = [None] + bullets  # титульный + пункты
    total = per * len(slides)
    nframes = int(total * FPS)
    out = os.path.join(ROOT, 'assets/video', f'{key}.mp4')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [ff, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
           '-f', 'lavfi', '-i', f'anullsrc=r=22050:cl=mono', '-shortest',
           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '32', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
           '-c:a', 'aac', '-b:a', '24k', out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    fT, fB, fS, fX = font(FONT_B, 60), font(FONT_B, 46), font(FONT_R, 26), font(FONT_B, 120)
    cache = {}
    for i in range(nframes):
        t = i / FPS
        si = min(int(t // per), len(slides) - 1)
        if si not in cache:
            img = Image.new('RGB', (W, H), (246, 245, 241))
            d = ImageDraw.Draw(img)
            # цветная плашка слева
            d.rectangle([0, 0, 18, H], fill=rgb)
            steps_logo(d, 70, 56, 44, rgb)
            d.text((128, 62), 'Ступени', font=font(FONT_B, 28), fill=(29, 27, 24))
            d.text((W - 70, 66), course, font=fS, fill=(120, 115, 108), anchor='ra')
            if slides[si] is None:
                d.text((70, 250), 'Урок', font=fS, fill=rgb)
                y = 290
                words, line = title.split(), ''
                for w in words:
                    test = (line + ' ' + w).strip()
                    if d.textlength(test, font=fT) > W - 160:
                        d.text((70, y), line, font=fT, fill=(29, 27, 24)); y += 74; line = w
                    else:
                        line = test
                d.text((70, y), line, font=fT, fill=(29, 27, 24))
                d.text((70, y + 100), f'{len(bullets)} ключевых идеи · демо-видео', font=fS, fill=(120, 115, 108))
            else:
                d.text((70, 200), f'{si:02d}', font=fX, fill=rgb + (0,))
                d.text((70, 360), slides[si], font=fB, fill=(29, 27, 24))
                d.text((70, 440), title, font=fS, fill=(120, 115, 108))
                # декоративные ступени справа
                for k in range(3):
                    x0 = W - 380 + k * 90
                    d.rounded_rectangle([x0, 520 - k * 80, W - 70, 560 - k * 80], radius=12, fill=tuple(min(255, c + (3 - k) * 40) for c in rgb))
            cache[si] = img
        frame = cache[si].copy()
        d = ImageDraw.Draw(frame)
        # прогресс и таймер
        d.rectangle([0, H - 8, int(W * t / total), H], fill=rgb)
        d.text((W - 70, H - 50), f'{int(t)//60}:{int(t)%60:02d} / {int(total)//60}:{int(total)%60:02d}', font=font(FONT_R, 22), fill=(150, 145, 138), anchor='ra')
        p.stdin.write(frame.tobytes())
    p.stdin.close()
    p.wait()
    print(f'{out}  {os.path.getsize(out) // 1024} КБ')


PDFS = {
    'photo-checklist': ('Чек-лист: настройка камеры перед съёмкой', '#f0643c', [
        ('Перед выходом', ['Зарядите телефон и освободите 2–3 ГБ памяти', 'Протрите объектив мягкой тканью', 'Включите сетку 3×3 в настройках камеры', 'Отключите цифровой зум: подходите ближе ногами']),
        ('На месте', ['Найдите источник света и встаньте к нему боком', 'Нажмите на объект и удерживайте: фиксация фокуса и экспозиции', 'Сдвиньте ползунок экспозиции вниз на 0,3–0,7 на ярком солнце', 'Снимайте серию из 5–10 кадров']),
        ('После съёмки', ['Выберите 1–2 лучших кадра, остальное удалите', 'Выровняйте горизонт и кадрируйте', 'Яркость и тени правьте аккуратно, до +20', 'Сохраните оригинал']),
    ]),
    'figma-hotkeys': ('Шпаргалка: горячие клавиши Figma', '#7c5cff', [
        ('Инструменты', ['F: фрейм', 'R: прямоугольник, O: эллипс', 'T: текст, P: перо', 'K: масштабирование с пропорциями']),
        ('Работа со слоями', ['Ctrl + G: сгруппировать, Ctrl + Shift + G: разгруппировать', 'Ctrl + Alt + G: обернуть во фрейм', 'Shift + A: Auto Layout', 'Ctrl + D: дублировать']),
        ('Навигация', ['Shift + 1: показать всё', 'Shift + 2: к выделенному', 'Пробел + мышь: перемещение по холсту', 'Ctrl + / : быстрый поиск команд']),
    ]),
    'excel-formulas': ('Справочник: 30 формул на каждый день', '#1f9d6b', [
        ('Считаем', ['СУММ, СРЗНАЧ, МИН, МАКС, СЧЁТ', 'СУММЕСЛИ(диапазон; условие; сумм_диапазон)', 'СЧЁТЕСЛИМН для нескольких условий', 'ОКРУГЛ(число; знаки)']),
        ('Ищем', ['ВПР(искомое; таблица; столбец; 0)', 'ИНДЕКС(диапазон; ПОИСКПОЗ(искомое; столбец; 0))', 'ПРОСМОТРX(искомое; где; что; "нет")', 'ЕСЛИОШИБКА(формула; "")']),
        ('Текст и даты', ['СЦЕП и & для склейки', 'ЛЕВСИМВ, ПРАВСИМВ, ПСТР, СЖПРОБЕЛЫ', 'СЕГОДНЯ(), РАЗНДАТ, РАБДЕНЬ', 'ТЕКСТ(дата; "ДД.ММ.ГГГГ")']),
    ]),
    'ai-prompts': ('Шаблоны промптов для офиса', '#2f6bff', [
        ('Структура промпта', ['Роль: «Ты опытный редактор деловых писем»', 'Задача и контекст: кто адресат, зачем пишем', 'Формат: длина, стиль, список или таблица', 'Ограничения: чего не делать']),
        ('Письма и документы', ['«Перепиши письмо вежливее и короче, сохрани факты»', '«Составь план встречи на 30 минут по теме ...»', '«Сделай протокол из этих заметок: решения, ответственные, сроки»', '«Предложи 5 вариантов темы письма»']),
        ('Проверка', ['Сверяйте цифры, даты и имена с источником', 'Не загружайте персональные и коммерческие данные', 'Просите указать, в чём модель не уверена', 'Финальный текст всегда вычитывает человек']),
    ]),
}


def render_pdf(key, title, color, sections):
    out = os.path.join(ROOT, 'assets/lesson-files', f'{key}.pdf')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_font(fontname='onr', fontfile=FONT_R)
    page.insert_font(fontname='onb', fontfile=FONT_B)
    rgb = tuple(c / 255 for c in hex2rgb(color))
    page.draw_rect(fitz.Rect(0, 0, 595, 8), color=None, fill=rgb)
    page.draw_rect(fitz.Rect(48, 48, 72, 72), color=None, fill=rgb)
    page.insert_text((82, 66), 'Ступени · онлайн-школа', fontname='onb', fontsize=12, color=(0.11, 0.1, 0.09))
    y = 120
    page.insert_textbox(fitz.Rect(48, y - 20, 547, y + 60), title, fontname='onb', fontsize=24, color=(0.11, 0.1, 0.09))
    y += 70
    for h, items in sections:
        page.draw_rect(fitz.Rect(48, y, 52, y + 18), color=None, fill=rgb)
        page.insert_text((62, y + 14), h, fontname='onb', fontsize=15, color=(0.11, 0.1, 0.09))
        y += 34
        for it in items:
            page.draw_rect(fitz.Rect(62, y - 9, 72, y + 1), color=rgb, width=1)
            page.insert_textbox(fitz.Rect(82, y - 12, 547, y + 30), it, fontname='onr', fontsize=12, color=(0.25, 0.24, 0.22))
            y += 26
        y += 18
    page.insert_text((48, 800), 'Материал к курсу школы «Ступени». Для личного использования учениками.', fontname='onr', fontsize=9, color=(0.55, 0.53, 0.5))
    doc.save(out, garbage=4, deflate=True)
    print(f'{out}  {os.path.getsize(out) // 1024} КБ')


if __name__ == '__main__':
    only = sys.argv[1:]
    for k, (t, b) in VIDEOS.items():
        if not only or k in only:
            render_video(k, t, b)
    for k, (t, c, s) in PDFS.items():
        if not only or k in only:
            render_pdf(k, t, c, s)
