require('dotenv').config();
const fs = require('fs');
const path = require('path');

const apiKey = process.env.SPREADSSHEET_API_KEY
const spreadsheetId = process.env.SPREADSSHEET_ID

// Получаем список всех листов в таблице
const getSheetNames = async () => {
  try {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?key=${apiKey}`;
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error('Ошибка при получении информации о таблице');
    }

    const result = await response.json();
    const sheetNames = result.sheets.map(sheet => sheet.properties.title);
    
    return sheetNames;
  } catch (err) {
    console.error('Ошибка:', err.message);
    return [];
  }
};

// Получаем данные из конкретного листа
const fetchSheetData = async (sheetName) => {
  try {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}?key=${apiKey}`;
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`Ошибка при загрузке данных из листа ${sheetName}`);
    }

    const result = await response.json();
    return result.values || [];
  } catch (err) {
    console.error(`Ошибка при загрузке ${sheetName}:`, err.message);
    return [];
  }
};

// Функция для установки вложенного значения по пути с точками
const setNestedValue = (obj, path, value) => {
  const keys = path.split('.');
  let current = obj;

  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (!current[key] || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key];
  }

  current[keys[keys.length - 1]] = value;
};

// Преобразуем данные из формата Google Sheets в объект переводов
const transformSheetData = (rows) => {
  if (!rows || rows.length === 0) {
    return { ru: {}, en: {} };
  }

  const headers = rows[0]; // Первая строка - заголовки
  const keyIndex = headers.indexOf('key');
  const ruIndex = headers.indexOf('ru');
  const enIndex = headers.indexOf('en');

  if (keyIndex === -1 || ruIndex === -1 || enIndex === -1) {
    console.error('Не найдены необходимые колонки (key, ru, en)');
    return { ru: {}, en: {} };
  }

  const translations = {
    ru: {},
    en: {}
  };

  // Пропускаем первую строку (заголовки) и обрабатываем остальные
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const key = row[keyIndex];
    const ruValue = row[ruIndex] || '';
    const enValue = row[enIndex] || '';

    if (key) { // Пропускаем пустые ключи
      // Используем функцию для создания вложенной структуры
      setNestedValue(translations.ru, key, ruValue);
      setNestedValue(translations.en, key, enValue);
    }
  }

  return translations;
};

// Создаем директории и записываем файлы
const saveTranslations = (sheetName, translations) => {
  const localesDir = path.join(process.cwd(), 'public/locales');
  const ruDir = path.join(localesDir, 'ru');
  const enDir = path.join(localesDir, 'en');

  // Создаем директории если их нет
  [localesDir, ruDir, enDir].forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`✓ Создана директория: ${dir}`);
    }
  });

  // Записываем файлы
  const fileName = `${sheetName}.json`;
  
  try {
    // Русский перевод
    fs.writeFileSync(
      path.join(ruDir, fileName),
      JSON.stringify(translations.ru, null, 2),
      'utf8'
    );
    console.log(`✓ Создан файл: locales/ru/${fileName}`);

    // Английский перевод
    fs.writeFileSync(
      path.join(enDir, fileName),
      JSON.stringify(translations.en, null, 2),
      'utf8'
    );
    console.log(`✓ Создан файл: locales/en/${fileName}`);
  } catch (err) {
    console.error(`✗ Ошибка при записи файлов для ${sheetName}:`, err.message);
  }
};

// Основная функция
const parseAllSheets = async () => {
  console.log('🚀 Начинаем парсинг Google Sheets...\n');

  // Получаем список всех листов
  const sheetNames = await getSheetNames();
  
  if (sheetNames.length === 0) {
    console.error('Не удалось получить список листов');
    return;
  }

  console.log(`📋 Найдено листов: ${sheetNames.length}`);
  console.log(`   ${sheetNames.join(', ')}\n`);

  // Обрабатываем каждый лист
  for (const sheetName of sheetNames) {
    console.log(`📄 Обработка листа: ${sheetName}`);
    
    const rows = await fetchSheetData(sheetName);
    const translations = transformSheetData(rows);
    
    const ruCount = Object.keys(translations.ru).length;
    const enCount = Object.keys(translations.en).length;
    
    console.log(`   Переводов - RU: ${ruCount}, EN: ${enCount}`);
    
    saveTranslations(sheetName, translations);
    console.log('');
  }

  console.log('✅ Парсинг завершен!');
};

// Запускаем парсинг
parseAllSheets().catch(err => {
  console.error('Критическая ошибка:', err);
});