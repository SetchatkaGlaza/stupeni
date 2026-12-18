// Каждый файл тестов получает свою временную базу с демо-данными: тесты не трогают data/ и не мешают друг другу.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll } from 'vitest'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stupeni-test-'))
process.env.DATA_DIR = dir
process.env.DEMO_MODE = '1'
process.env.PUBLIC_URL = 'http://localhost:3000'
delete process.env.TELEGRAM_BOT_TOKEN
delete process.env.SMTP_URL
delete process.env.YOOKASSA_SHOP_ID
delete process.env.YOOKASSA_SECRET_KEY

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))
