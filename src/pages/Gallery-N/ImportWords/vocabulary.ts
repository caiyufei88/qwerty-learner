import type { Word } from '@/typings'

export type DraftWord = {
  name: string
  translation: string
  usphone?: string
  ukphone?: string
}

const wordHeader = /^(单词|词条|英文|英语|英文单词|word|english|headword|name)$/i
const translationHeader = /^(中文|释义|中文释义|中文翻译|翻译|词义|translation|trans|definition|chinese|meaning)$/i
const englishWord = /^[a-z]+(?:[ '-][a-z]+)*$/i
const chineseCharacter = /[\u3400-\u9fff]/

export function normaliseWordName(value: string) {
  return value.normalize('NFKC').trim().replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ')
}

export function isValidWordName(value: string) {
  return englishWord.test(normaliseWordName(value))
}

export function parseVocabularyText(text: string): DraftWord[] {
  return text.split(/\r?\n/).flatMap((raw) => {
    let line = raw.trim().replace(/^\d+\s*[.)、:]\s*/, '')
    if (!line || /^(unit|lesson|chapter)\s+\d+/i.test(line)) return []
    if (wordHeader.test(line) || /^(word|english|单词|英文)\s+(meaning|translation|中文|释义)\b/i.test(line)) return []

    const reading = line.match(/(?:^|\s)(\/[\w\u00c0-\u02ff .ˈˌ:]+\/|\[[^\]]{1,32}\])/)
    if (reading) line = line.replace(reading[0], ' ')
    const separator = /[\t|:：]|\s[-–—]\s/.exec(line)
    const firstChinese = line.search(chineseCharacter)
    const split = separator?.index !== undefined && (firstChinese < 0 || separator.index < firstChinese) ? separator.index : firstChinese
    const rawName = split < 0 ? line : line.slice(0, split)
    const name = normaliseWordName(rawName.replace(/\s+(?:adj|adv|prep|conj|pron|det|num|vt|vi|v|n)\.?\s*$/i, ''))
    if (wordHeader.test(name) || !isValidWordName(name)) return []

    const translation =
      split < 0
        ? ''
        : line
            .slice(split)
            .replace(/^[\s|:：–—-]+/, '')
            .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1')
            .trim()
    return [{ name, translation, ukphone: reading?.[1].slice(1, -1) }]
  })
}

export async function readVocabularyCsv(file: File): Promise<DraftWord[]> {
  const { read, utils } = await import('xlsx')
  const workbook = read(await file.text(), { type: 'string', raw: true })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  if (!sheet) return []
  const rows = utils.sheet_to_json<string[]>(sheet, { header: 1, blankrows: false, defval: '' })
  const headings = rows[0]?.map((cell) => String(cell).trim()) ?? []
  const wordIndex = headings.findIndex((heading) => wordHeader.test(heading))
  const translationIndex = headings.findIndex((heading) => translationHeader.test(heading))
  const hasHeader = wordIndex >= 0 || translationIndex >= 0
  const usIndex = headings.findIndex((heading) => /^(usphone|美式音标)$/i.test(heading))
  const ukIndex = headings.findIndex((heading) => /^(ukphone|英式音标|音标|ipa)$/i.test(heading))
  const wordColumn = wordIndex >= 0 ? wordIndex : 0
  const glossColumn = translationIndex >= 0 ? translationIndex : wordColumn === 0 ? 1 : 0

  return rows.slice(hasHeader ? 1 : 0).map((row) => ({
    name: String(row[wordColumn] ?? ''),
    translation: String(row[glossColumn] ?? ''),
    usphone: row[usIndex],
    ukphone: row[ukIndex],
  }))
}

export function compileWordBook(entries: DraftWord[]): Word[] {
  const words = new Map<string, Word>()
  entries.forEach((entry) => {
    const name = normaliseWordName(entry.name)
    if (!isValidWordName(name)) return
    const key = name.toLowerCase()
    const old = words.get(key)
    const translations = entry.translation
      .split(/[；;]/)
      .map((value) => value.trim())
      .filter(Boolean)
    words.set(key, {
      name: old?.name ?? name,
      trans: Array.from(new Set([...(old?.trans ?? []), ...translations])),
      usphone: old?.usphone || String(entry.usphone ?? '').trim(),
      ukphone: old?.ukphone || String(entry.ukphone ?? '').trim(),
    })
  })
  return Array.from(words.values())
}
