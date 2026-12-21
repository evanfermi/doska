"""Heavy test board: several years, many groups, blocks and notes (shared by tests)."""
import random, datetime as dt

def heavy(start, years):
    rnd = random.Random(7)
    groups, days, notes = {}, {}, {}
    names = ['Каникулы', 'Сессия', 'Проект', 'Отпуск', 'Спорт', 'Курс', 'Поездка', 'Работа']
    cols = ['yellow', 'orange', 'pink', 'violet', 'blue', 'teal', 'green', 'red']
    d0 = dt.date(start, 1, 1); n = (dt.date(start + years, 1, 1) - d0).days
    for g in range(8 * years):
        s = rnd.randrange(n - 20); ln = rnd.randrange(4, 20)
        groups[f'g{g}'] = {'name': rnd.choice(names), 'color': rnd.choice(cols),
                           'days': [(d0 + dt.timedelta(s + i)).isoformat() for i in range(ln)], 'comments': [], 'createdAt': g}
    for i in range(n):
        k = (d0 + dt.timedelta(i)).isoformat()
        if rnd.random() < .45:
            t = 420; bl = []
            for j in range(rnd.randrange(1, 6)):
                dur = rnd.choice([30, 60, 90, 120]); bl.append({'id': f'{k}-{j}', 'title': 'Блок', 'start': t, 'dur': dur, 'color': '#7FB3D5', 'done': False}); t += dur + 15
            days[k] = bl
        if rnd.random() < .2: notes[k] = 'Заметка ' * rnd.randrange(1, 6)
    return {'v': 1, 'notes': notes, 'groups': groups, 'days': days, 'templates': {},
            'cfg': {'pastOn': True, 'pastStyle': 'fill', 'start': start, 'count': years, 'layout': 'col', 'autoStripe': False}}
