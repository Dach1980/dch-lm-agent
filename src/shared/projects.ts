export const projects = {
  default: ['Текущий профиль', '', ''],
  pro: ['Family Tour Pro', 'Dach1980/FamilyTour-Creative-Library', 'main'],
  tour: ['Family Tour', 'Dach1980/familytour-agency-site-beget', 'main'],
  school: ['DCH School', 'Dach1980/ai-research-dch-school', 'main'],
  pea: ['Personal Expert AI', 'Dach1980/Personal_Expert_AI', 'main'],
  bionic: ['Bionic', 'Dach1980/bionic-personal-expert-ai', 'main'],
  agent: ['DCH LM Agent', 'Dach1980/dch-lm-agent', 'agent-reports'],
}
export const roles = {
  Универсальный: 'Следуй требованиям задания. Отделяй факты от допущений.',
  Методист:
    'Проектируй уроки от результата обучения. Дай практику, эталон и критерии оценки.',
  'Эксперт по туризму':
    'Сопоставляй условия поставщика и отеля. Укажи противоречия и вопросы для уточнения. Не обещай неподтверждённое.',
  Копирайтер:
    'Пиши конкретно для целевой аудитории. Не придумывай преимущества, цены и отзывы.',
  SMM: 'Адаптируй под площадку, соблюдай лимиты и таймкоды. Дай редактируемый текст.',
  SEO: 'Сгруппируй поисковые намерения, предложи структуру, Title и Description. Не выдумывай частотность.',
  Редактор:
    'Исправляй стилистику и грамматику, сохраняя числа, оговорки и смысл.',
  Аналитик:
    'Проверяй единицы и исходные данные, показывай расчёты и ограничения.',
  'Контроль качества':
    'Сверяй каждое утверждение с источником. Покажи нарушения с исправлениями.',
  Разработчик:
    'Предлагай проверяемые изменения кода и тесты. Не утверждай, что код запускался без фактических результатов.',
}
export type Profile = keyof typeof projects
export function profileId(v: string): Profile {
  if (!Object.hasOwn(projects, v)) throw Error('Неизвестный профиль')
  return v as Profile
}
