const fs = require('fs')
const path = require('path')

const listenerPath = path.join(__dirname, '..', 'app', 'runtime', 'listener.json')

function isTruthy(value) {
  return /^(1|true|yes|on)$/i.test(String(value || '').trim())
}

function parsePort(value, fallback = 7070) {
  const raw = String(value ?? '').trim()
  if (!raw) return fallback
  if (!/^\d+$/.test(raw)) {
    throw new Error(`ORANGE_PORT must be a number between 1 and 65535, got: ${raw}`)
  }
  const port = Number(raw)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`ORANGE_PORT must be between 1 and 65535, got: ${raw}`)
  }
  return port
}

function formatUrlHost(host) {
  if (host.includes(':') && !host.startsWith('[')) return `[${host}]`
  return host
}

function readListenerSettings(file) {
  try {
    const settings = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!settings || !Number.isInteger(settings.port) ||
        (settings.allow_lan_http !== undefined && typeof settings.allow_lan_http !== 'boolean')) {
      throw new Error('Invalid Orange listener settings in runtime/listener.json.')
    }
    return settings
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return null
  }
}

function resolveNetworkConfig(env = process.env, settingsPath = listenerPath) {
  const saved = readListenerSettings(settingsPath)
  const accessMode = saved ? saved.mode : String(env.ORANGE_ACCESS_MODE ?? 'open-lan').trim().toLowerCase()
  if (!['local', 'open-lan', 'team'].includes(accessMode)) {
    throw new Error('ORANGE_ACCESS_MODE must be local, open-lan, or team.')
  }
  const allowLanHttp = accessMode !== 'local' && (saved
    ? saved.allow_lan_http === true
    : /^(1|true|yes)$/i.test(String(env.ORANGE_ALLOW_LAN_HTTP ?? '').trim()))
  const shareLocal = isTruthy(env.PINOKIO_SHARE_LOCAL)
  const requestedHost = String(env.ORANGE_HOST || '').trim()
  const bindHost = requestedHost || (accessMode === 'open-lan' || allowLanHttp ? '0.0.0.0' : '127.0.0.1')
  const port = parsePort(saved ? saved.port : env.ORANGE_PORT)

  if (/\s/.test(bindHost)) {
    throw new Error(`ORANGE_HOST must be a hostname or IP address without spaces, got: ${bindHost}`)
  }

  const wildcard = bindHost === '0.0.0.0' || bindHost === '::' || bindHost === '[::]'
  const openHost = wildcard ? '127.0.0.1' : bindHost
  const localUrl = `http://${formatUrlHost(openHost)}:${port}`

  return {
    accessMode,
    allowLanHttp,
    shareLocal,
    bindHost,
    port,
    openHost,
    localUrl,
  }
}

module.exports = {
  isTruthy,
  parsePort,
  resolveNetworkConfig,
}
