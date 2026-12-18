// Пересоздать базу с демо-данными: npm run seed (ВНИМАНИЕ: удаляет текущую базу и загрузки в DATA_DIR).
import fs from 'node:fs'
import path from 'node:path'

const DATA = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'))
if (process.env.NODE_ENV === 'production' && process.argv[2] !== '--force') {
  console.error('В production база не пересоздаётся без флага --force')
  process.exit(1)
}
for (const f of ['stupeni.sqlite', 'stupeni.sqlite-wal', 'stupeni.sqlite-shm']) fs.rmSync(path.join(DATA, f), { force: true })
fs.rmSync(path.join(DATA, 'uploads'), { recursive: true, force: true })

async function main() {
  const { db } = await import('../lib/db')
  const n = (t: string) => (db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n
  console.log(`База создана: ${DATA}`)
  console.log({ users: n('users'), courses: n('courses'), lessons: n('lessons'), orders: n('orders'), homeworks: n('homeworks'), certificates: n('certificates') })
  console.log('Вход: admin@stupeni.demo / curator@stupeni.demo / student@stupeni.demo, пароль demo12345')
}
void main()
