/**
 * ComicFlip — AI helpers (перевод, досье, объяснение страницы)
 * Работает только если пользователь указал API key в настройках.
 * Без ключа возвращает понятное сообщение.
 */

const AI = (() => {
  async function callChat({ messages, system }) {
    const s = Storage.getSettings();
    if (!s.aiKey) {
      return {
        ok: false,
        text: 'Добавь API-ключ в Настройках → AI / Перевод.\nПоддерживаются OpenAI, DeepSeek и свой endpoint.',
      };
    }

    const base = (s.aiBase || 'https://api.openai.com/v1').replace(/\/$/, '');
    const url = `${base}/chat/completions`;

    const body = {
      model: s.aiModel || 'gpt-4o-mini',
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        ...messages,
      ],
      temperature: 0.4,
    };

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${s.aiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text();
        return { ok: false, text: `Ошибка API (${res.status}): ${errText.slice(0, 200)}` };
      }

      const data = await res.json();
      const text = data.choices?.[0]?.message?.content || 'Пустой ответ';
      return { ok: true, text };
    } catch (e) {
      return {
        ok: false,
        text: `Сеть/CORS: ${e.message}. На телефоне для OpenAI обычно нужен прокси или свой backend.`,
      };
    }
  }

  async function translateText(text, { context = '', style = 'comic' } = {}) {
    const system = `Ты переводчик комиксов. Переводи реплики на русский, сохраняя тон, юмор и характер персонажей.
Учитывай контекст сцены. Имитируй короткие реплики комикса, не раздувай текст.
Отвечай только переводом, без пояснений.`;
    return callChat({
      system,
      messages: [
        {
          role: 'user',
          content: `Контекст: ${context || 'нет'}\n\nТекст для перевода:\n${text}`,
        },
      ],
    });
  }

  async function explainPage(description) {
    const system = `Ты помощник по комиксам. Кратко и понятно объясняешь, что происходит на странице.
Пиши простым языком, 3–6 предложений.`;
    return callChat({
      system,
      messages: [{ role: 'user', content: description }],
    });
  }

  async function characterDossier(name, seriesHint = '') {
    const system = `Ты энциклопедия комиксов. Дай краткое досье персонажа: кто он, силы/роль, важные факты, в каких сериях появляется.
Если точных данных нет — скажи об этом и дай наиболее вероятную информацию.`;
    return callChat({
      system,
      messages: [
        {
          role: 'user',
          content: `Персонаж: ${name}\nСерия/контекст: ${seriesHint || 'не указан'}`,
        },
      ],
    });
  }

  async function chronology(title) {
    const system = `Ты эксперт по хронологии комиксов. Кратко опиши, что стоит прочитать до этого выпуска и что идёт дальше (если известно).`;
    return callChat({
      system,
      messages: [{ role: 'user', content: `Комикс/выпуск: ${title}` }],
    });
  }

  return {
    translateText,
    explainPage,
    characterDossier,
    chronology,
  };
})();
