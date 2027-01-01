import { MongoBinary } from 'mongodb-memory-server-core'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const directory = fileURLToPath(new URL('./.mongo', import.meta.url))
mkdirSync(directory, { recursive: true })
const binary = await MongoBinary.getPath({ version: '8.0.12' })
const mongo = spawn(
  binary,
  [
    '--dbpath',
    directory,
    '--bind_ip',
    '127.0.0.1',
    '--port',
    '27017',
    '--logpath',
    directory + '/mongod.log',
    '--logappend',
  ],
  { stdio: 'inherit', windowsHide: true },
)
mongo.on('spawn', () =>
  console.log('MongoDB · 127.0.0.1:27017 · .mongo/mongod.log'),
)
mongo.on('exit', (code) => {
  process.exitCode = code ?? 1
})
