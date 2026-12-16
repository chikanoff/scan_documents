const TECHNICAL =
  /traceback|exception|connecterror|httpx|sqlalchemy|validation error|pydantic|internal server error|unavailable:|error:\d|openrouter_api_key|<[a-z][\s\S]*>/i

/** Прячет коды и имена классов, которые уже попали в сохранённые документы. */
export function friendlyError(raw: string | null | undefined, status?: number): string {
  const text = (raw ?? '').trim()
  const page = text.match(/(?:page|страница)\s+(\d+)/i)

  if (/timeout|timed out/i.test(text)) {
    return page
      ? `Страница ${page[1]}: сервис слишком долго не отвечал.`
      : 'Сервис слишком долго не отвечал. Попробуйте ещё раз.'
  }
  if (/openrouter_api_key|нет openrouter/i.test(text)) {
    return 'Запасной сервис распознавания не настроен. Обратитесь к администратору.'
  }
  if (/hex/i.test(text)) {
    return 'УИ должен состоять из 24 знаков: цифры и латинские буквы.'
  }
  if (text && TECHNICAL.test(text)) {
    if (page) return `Страница ${page[1]}: не удалось прочитать текст.`
    if (/unavailable|connecterror|connection refused|failed to fetch|network/i.test(text)) {
      return 'Сервис распознавания сейчас недоступен.'
    }
    if (/validation error|pydantic/i.test(text)) {
      return 'Распознанный текст не удалось разложить в таблицу.'
    }
    return 'Не удалось обработать документ. Попробуйте загрузить его ещё раз.'
  }
  if (text && !text.startsWith('{') && !text.startsWith('[')) {
    return text
  }
  if (status === 401) return 'Нужно войти в систему.'
  if (status === 403) return 'Недостаточно прав для этого действия.'
  if (status === 404) return 'Не найдено.'
  if (status === 413) return 'Файл слишком большой.'
  if (status != null && status >= 500) {
    return 'Сервер не смог выполнить действие. Попробуйте ещё раз.'
  }
  return 'Не удалось выполнить действие. Попробуйте ещё раз.'
}
