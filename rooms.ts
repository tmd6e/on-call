import { randomInt } from "node:crypto"
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { createEngine, token, hash } from "./engine.ts"
import { rules, type Mode } from "./game.ts"
import { createChannel } from "./channel.ts"
import { createBridge } from "./bridge.ts"

type Room = {
  id: string
  name: string
  host: string
  company: string
  mode: Mode
  seed: number
  code: string
  locked: boolean
  started: boolean
  members: string[]
  // Unlike members, these hashes can never authenticate an HTTP or LAN request.
  // Keep a departed guest's hash so a new invitation can reclaim the same identity.
  remoteGuests?: string[]
  banned?: string[]
}
type Sharing = {
  origin: string
  localOnly: boolean
  lanAvailable: boolean
  toggle: (id: string, enabled: boolean) => Promise<void>
  isShared: (id: string) => boolean
  lanOrigin: string
}
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
function newCode() {
  return Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("")
}
export function createRooms(dir: string, sharing: Sharing) {
  const path = join(dir, "rooms.json")
  const rooms: Room[] = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : []
  const active = new Map<string, ReturnType<typeof open>>()
  function save() {
    writeFileSync(path + ".new", JSON.stringify(rooms), { mode: 0o600 })
    renameSync(path + ".new", path)
  }
  function open(room: Room, existing?: ReturnType<typeof createEngine>) {
    const engine = existing ?? createEngine(join(dir, "rooms", room.id), room.seed, room.mode)
    const ready = new Set<string>()
    const channel = createChannel(
      () => engine,
      () => {
        const lanEnabled = sharing.isShared(room.id)
        const { id, name, host, code, started, locked } = room
        return {
          room: {
            id,
            name,
            host,
            code,
            started,
            locked,
            ready: [...ready],
            capacity: 8,
            localOnly: sharing.localOnly && !lanEnabled,
            origin: lanEnabled ? sharing.lanOrigin : sharing.origin,
            lanAvailable: sharing.lanAvailable,
            lanEnabled,
          },
        }
      },
      () => room.started,
      (name) => ready.delete(name),
    )
    function remoteGuest(name: string, credential: string) {
      if (room.banned?.includes(hash(credential))) throw Error("You are banned from this room.")
      if (credential) {
        if (!room.remoteGuests?.includes(hash(credential)) || engine.isHost(credential))
          throw Error("This guest session is not valid for this room.")
        // A dropped connection keeps its seat, including in a locked room.
        if (engine.identify(credential)) return credential
      }
      if (room.locked) throw Error("This room is locked. Ask the host to unlock it.")
      const key = engine.admit(name, credential)
      if (engine.isHost(key) || room.members.includes(hash(key))) throw Error("A guest session is required.")
      if (key !== credential) {
        room.remoteGuests ??= []
        room.remoteGuests.push(hash(key))
        save()
      }
      return key
    }
    async function action(key: string, type: string, b: any = {}, onLeave?: () => void) {
      const player = engine.identify(key)
      if (!player) throw Error("Join this room first.")
      const host = engine.isHost(key)
      if (type === "room.leave") {
        if (!host) {
          engine.releaseGuest(key)
          room.members = room.members.filter((h) => h !== hash(key))
          save()
        }
        // Queue the application-level acknowledgement before sending a close frame.
        onLeave?.()
        channel.close(key)
      } else if (type === "room.ready") {
        if (host || room.started || typeof b.ready !== "boolean")
          throw Error("Readiness is for guests in the lobby.")
        if (b.ready) ready.add(player.name)
        else ready.delete(player.name)
      } else if (type.startsWith("room.")) {
        if (!host) throw Error("Only the host can do that.")
        if (type === "room.kick" || type === "room.ban") {
          if (typeof b.name !== "string") throw Error("Choose a player.")
          const digest = engine.releaseGuest(b.name, true)
          if (type === "room.ban") {
            ;(room.banned ??= []).push(digest)
            room.locked = true
          }
          room.members = room.members.filter((x) => x !== digest)
          channel.close(undefined, false, b.name)
        } else if (type === "room.rotate") {
          let next = newCode()
          while (rooms.some((r) => r.code === next)) next = newCode()
          room.code = next
        } else if (type === "room.start") {
          room.started = true
          ready.clear()
        } else if (type === "room.lock" && typeof b.locked === "boolean") room.locked = b.locked
        else if (type === "room.lan" && typeof b.enabled === "boolean") {
          await sharing.toggle(room.id, b.enabled)
          if (!b.enabled) channel.close(undefined, true)
        } else throw Error("Unknown room action.")
        save()
      } else {
        if (!room.started) throw Error("Wait for the host to start the shift.")
        if (type === "invite") throw Error("Share the room code instead.")
        const remote = !!room.remoteGuests?.includes(hash(key))
        const result = await engine.action(player, type, b, remote)
        channel.push()
        return result
      }
      channel.push()
      return {}
    }
    const remote = createBridge(channel, remoteGuest, action)
    const instance = {
      engine,
      channel,
      action,
      room,
      bridge: remote.open,
      stopBridge: remote.close,
      idle: Date.now(),
    }
    active.set(room.id, instance)
    return instance
  }
  function instance(room: Room) {
    const item = active.get(room.id) || open(room)
    item.idle = Date.now()
    return item
  }
  function create(b: any) {
    const name = typeof b.roomName === "string" && b.roomName.trim()
    if (!name || name.length > 40 || /[\x00-\x1f\x7f-\x9f]/.test(name))
      throw Error("Choose a room name between 1 and 40 characters.")
    if (
      typeof b.name !== "string" ||
      !/^[\p{L}\p{N} ._-]{1,28}$/u.test(b.name.trim()) ||
      typeof b.mode !== "string" ||
      !Object.hasOwn(rules, b.mode) ||
      !Number.isInteger(b.seed) ||
      b.seed < 0 ||
      b.seed > 4294967295
    )
      throw Error("Choose a valid player name and game mode.")
    const id = token().slice(0, 24)
    let code = newCode()
    while (rooms.some((x) => x.code === code)) code = newCode()
    const engine = createEngine(join(dir, "rooms", id), b.seed, b.mode)
    try {
      const key = engine.register(b.name, "", true)
      const room: Room = {
        id,
        code,
        name,
        mode: b.mode,
        seed: b.seed,
        host: engine.identify(key)!.name,
        company: engine.company.name,
        started: false,
        locked: false,
        members: [hash(key)],
      }
      rooms.unshift(room)
      save()
      open(room, engine)
      return { id, key }
    } catch (error) {
      engine.close()
      throw error
    }
  }
  function joinRoom(b: any, cookie: (id: string) => string, lan = false) {
    const code = typeof b.code === "string" && b.code.toUpperCase().replace(/[\s–—-]/g, "")
    const room = rooms.find((r) => r.code === code && (!lan || sharing.isShared(r.id)))
    if (!room) throw Error("Room not found. Check the code and make sure you’re on the host’s server.")
    const current = cookie(room.id)
    if (room.banned?.includes(hash(current))) throw Error("You are banned from this room.")
    if (current && room.remoteGuests?.includes(hash(current)))
      throw Error("Use the internet invitation to rejoin.")
    if (current && room.members.includes(hash(current))) return { id: room.id, key: current }
    if (room.locked) throw Error("This room is locked. Ask the host to unlock it.")
    const item = instance(room)
    const key = item.engine.admit(b.name, current)
    room.members.push(hash(key))
    save()
    item.channel.push()
    return { id: room.id, key }
  }
  function access(id: string, key: string, lan = false) {
    if (!key || (lan && !sharing.isShared(id))) return
    const room = rooms.find((r) => r.id === id && r.members.includes(hash(key)))
    if (room) return instance(room)
  }
  function mine(cookie: (id: string) => string, lan = false) {
    return rooms.flatMap((r) => {
      if (lan && !sharing.isShared(r.id)) return []
      const key = cookie(r.id)
      if (!key || !r.members.includes(hash(key))) return []
      return [
        {
          id: r.id,
          name: r.name,
          mode: r.mode,
          company: r.company,
          host: r.members[0] === hash(key),
          started: r.started,
        },
      ]
    })
  }
  function tick(seconds: number) {
    for (const [id, item] of active) {
      if (!item.channel.size) {
        if (Date.now() - item.idle > 120000) {
          item.stopBridge()
          item.engine.close()
          active.delete(id)
        }
        continue
      }
      item.idle = Date.now()
      if (item.room.started) {
        item.engine.tick(seconds)
        item.channel.push()
      }
    }
  }
  function close() {
    for (const item of active.values()) {
      item.stopBridge()
      item.channel.close()
      item.engine.close()
    }
    active.clear()
  }
  return { access, create, join: joinRoom, mine, tick, close }
}
