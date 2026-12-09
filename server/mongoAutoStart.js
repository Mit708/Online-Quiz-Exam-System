import net from 'net'
import fs from 'fs'
import path from 'path'
import { spawn, execSync } from 'child_process'
import os from 'os'

export function isPortOpen(port = 27017, host = '127.0.0.1') {
  return new Promise(resolve => {
    const socket = net.createConnection({ port, host }, () => {
      socket.destroy()
      resolve(true)
    })
    socket.setTimeout(1200)
    socket.on('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.on('error', () => resolve(false))
  })
}

export async function ensureMongoRunning(port = 27017) {
  const isOpen = await isPortOpen(port)
  if (isOpen) {
    console.log(`🍃 [MongoDB] Service is already running and listening on port ${port}.`)
    return true
  }

  console.log(`🔍 [MongoDB] Port ${port} is not open. Attempting to start local MongoDB service...`)

  // 1. Try starting the official Windows MongoDB service first (preserves primary dbPath)
  if (process.platform === 'win32') {
    try {
      execSync('net start MongoDB', { stdio: 'ignore', timeout: 8000, windowsHide: true })
      for (let i = 0; i < 16; i++) {
        await new Promise(r => setTimeout(r, 400))
        if (await isPortOpen(port)) {
          console.log(`✅ [MongoDB] Windows MongoDB service started on port ${port}.`)
          return true
        }
      }
    } catch {
      // Service may already be starting, require elevation, or not be registered; try direct binary below
    }
  }

  // 2. Candidate paths for mongod.exe and mongod.cfg on Windows
  const candidateInstalls = [
    {
      bin: 'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
      cfg: 'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.cfg'
    },
    {
      bin: 'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe',
      cfg: 'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.cfg'
    },
    {
      bin: 'C:\\Program Files\\MongoDB\\Server\\6.0\\bin\\mongod.exe',
      cfg: 'C:\\Program Files\\MongoDB\\Server\\6.0\\bin\\mongod.cfg'
    }
  ]

  let mongodBin = null
  let mongodCfg = null
  for (const entry of candidateInstalls) {
    try {
      if (fs.existsSync(entry.bin)) {
        mongodBin = entry.bin
        if (fs.existsSync(entry.cfg)) {
          mongodCfg = entry.cfg
        }
        break
      }
    } catch { /* ignore */ }
  }

  if (!mongodBin) {
    mongodBin = 'mongod'
  }

  // Use primary mongod.cfg when available, otherwise safe user home storage directory
  let spawnArgs = []
  let storageLabel = ''
  if (mongodCfg) {
    spawnArgs = ['--config', mongodCfg]
    storageLabel = mongodCfg
  } else {
    const userHome = os.homedir()
    const dbPath = path.join(userHome, 'mongodb_data')
    try {
      if (!fs.existsSync(dbPath)) {
        fs.mkdirSync(dbPath, { recursive: true })
        console.log(`📁 [MongoDB] Created database storage directory at ${dbPath}`)
      }
    } catch (err) {
      console.warn(`⚠️ Could not create ${dbPath}:`, err.message)
    }
    spawnArgs = ['--dbpath', dbPath, '--port', String(port), '--bind_ip', '127.0.0.1']
    storageLabel = dbPath
  }

  try {
    const child = spawn(mongodBin, spawnArgs, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    })
    child.unref()

    // Poll until port is open or timeout after 12 seconds
    for (let i = 0; i < 24; i++) {
      await new Promise(r => setTimeout(r, 500))
      const ready = await isPortOpen(port)
      if (ready) {
        console.log(`✅ [MongoDB] Started local MongoDB server on port ${port} (${storageLabel})`)
        return true
      }
    }
  } catch (spawnErr) {
    console.warn(`⚠️ [MongoDB] Auto-start attempt failed:`, spawnErr.message)
  }

  return await isPortOpen(port)
}
