/**
 * Reading a session's files, and its project's. A mod cannot watch files,
 * so each read lists the session's folders and its project's, or is handed
 * the project's listing where a look listed it already, and reads again
 * only a file whose size or time moved since it was last read. A file
 * listed that does not read by its read is not there, as a folder listed
 * that does not list is empty, and the read says it was read only in part
 * (`isWhole`): the lines it left out can show an item closed or gone that
 * is not. Also the folders sitrep files projects and sessions under, a
 * file's text where it is there, and a file the window writes itself, as
 * it stands.
 */
import type { FsEntry } from 'claude-code'
import {
  isSessionId,
  LOG_SUFFIX,
  PRESENCE_SUFFIX,
  projectPaths,
  sessionsDir,
  writerOf,
  type Session,
  type SessionFiles,
  type SessionPaths,
} from '../core'
import type { Host } from './host'

/** A session's files as one read found them, and whether every file and folder its listings showed read: one that did not is left out, as not there. */
export type FilesRead = SessionFiles & { isWhole: boolean }

/** A session folded from one read of its files, and whether that read was whole (`FilesRead`). */
export type FoldedRead = { session: Session; isWhole: boolean }

/** A session's files as they stand, each read again only once it changed; `listing` its project folder's, where the caller has it. */
export type Reader = (
  host: Host,
  paths: SessionPaths,
  listing?: readonly FsEntry[],
) => Promise<FilesRead>

/** A file's text, and the size and time it had when read. */
type Held = { size: number; mtimeMs: number; text: string }

/** A read of a session's files under way: whether every file and folder its listings showed has read so far. */
type Reading = { isWhole: boolean }

/** A folder's entries; none where it does not list, which `reading`, given, notes as read in part. */
const listed = async (host: Host, dir: string, reading?: Reading) => {
  const entries = await host.fs.list(dir).catch((): FsEntry[] | undefined => undefined)

  if (entries === undefined && reading !== undefined) {
    reading.isWhole = false
  }

  return entries ?? []
}

/** The entry `entries`, the listing of `dir`, has for `path`, of the kind given. */
const entryAt = (entries: readonly FsEntry[], dir: string, path: string, kind: FsEntry['kind']) =>
  entries.find(entry => entry.kind === kind && `${dir}/${entry.name}` === path)

const folderNames = (entries: readonly FsEntry[]) =>
  entries.filter(entry => entry.kind === 'dir').map(entry => entry.name)

/** The names of the folders in `dir`; none while it is not there. */
export const foldersIn = async (host: Host, dir: string) => folderNames(await listed(host, dir))

/**
 * A folder's entries, listed only once `top`, the listing of the folder
 * `dir` it sits in, shows it: an inbox is not there before its first
 * letter, a project may file no session yet, and a listing that fails is a
 * line in the debug log at every look.
 */
const listedIn = (
  host: Host,
  dir: string,
  top: readonly FsEntry[],
  path: string,
  reading?: Reading,
) => (entryAt(top, dir, path, 'dir') === undefined ? [] : listed(host, path, reading))

/** A project folder's listing, and the sessions it files: its folders of sessions named as a session id is. */
export const filedIn = async (host: Host, root: string, key: string) => {
  const { dir } = projectPaths(root, key)
  const listing = await listed(host, dir)
  const sessions = folderNames(await listedIn(host, dir, listing, sessionsDir(root, key)))

  return { listing, sessions: sessions.filter(isSessionId) }
}

/** The sessions a project files. */
export const sessionsFiled = async (host: Host, root: string, key: string) =>
  (await filedIn(host, root, key)).sessions

/** A file's text; undefined while it is not there, or cannot be read. */
export const textAt = (host: Host, path: string) =>
  host.fs.read(path).catch((): string | undefined => undefined)

/**
 * A file the window writes itself, as it stands, so its count goes on and
 * its next write carries every line it had; empty before its first line,
 * and once gone by its read. One there that cannot be read rejects: the
 * window's next write, of the whole file, would lose its lines.
 */
export const ownText = async (host: Host, path: string) => {
  if (!(await host.fs.exists(path))) {
    return ''
  }

  try {
    return await host.fs.read(path)
  } catch (error) {
    if (await host.fs.exists(path)) {
      throw error
    }

    return ''
  }
}

export const createReader = (): Reader => {
  const held = new Map<string, Held>()

  /** A listed file's text, read again only once it changed; undefined once it is gone, which the read notes as read in part. */
  const textOf = async (host: Host, path: string, { size, mtimeMs }: FsEntry, reading: Reading) => {
    const last = held.get(path)

    if (last?.size === size && last.mtimeMs === mtimeMs) {
      return last.text
    }

    const text = await textAt(host, path)

    if (text === undefined) {
      reading.isWhole = false
    } else {
      held.set(path, { size, mtimeMs, text })
    }

    return text
  }

  /** The texts of a folder's files with the suffix, by the writer each is named for. */
  const byWriter = async (
    host: Host,
    dir: string,
    entries: readonly FsEntry[],
    suffix: string,
    reading: Reading,
  ) => {
    const files = entries.flatMap(entry => {
      const writer = entry.kind === 'file' ? writerOf(entry.name, suffix) : undefined

      return writer === undefined ? [] : [{ writer, entry }]
    })
    const texts = await Promise.all(
      files.map(async ({ writer, entry }) => ({
        writer,
        text: await textOf(host, `${dir}/${entry.name}`, entry, reading),
      })),
    )

    return Object.fromEntries(
      texts.flatMap(({ writer, text }) => (text === undefined ? [] : [[writer, text]])),
    )
  }

  /**
   * A session's files, `first` its folder's listing, `reading` noting what
   * does not read. The heartbeats are read before everything else, and the
   * folder listed again after them where it has any: a window writes a
   * send's lines down before its heartbeat stops saying the send, so lines
   * read after the heartbeat miss nothing it no longer says.
   */
  const filesIn = async (
    host: Host,
    paths: SessionPaths,
    first: readonly FsEntry[],
    reading: Reading,
  ): Promise<Omit<SessionFiles, 'project'>> => {
    const beats = await listedIn(host, paths.dir, first, paths.presence, reading)
    const presence = await byWriter(host, paths.presence, beats, PRESENCE_SUFFIX, reading)
    const top = beats.length === 0 ? first : await listed(host, paths.dir)
    const inbox = await listedIn(host, paths.dir, top, paths.inbox, reading)
    const meta = entryAt(top, paths.dir, paths.meta, 'file')

    return {
      meta: (meta === undefined ? undefined : await textOf(host, paths.meta, meta, reading)) ?? '',
      logs: await byWriter(host, paths.dir, top, LOG_SUFFIX, reading),
      inbox: await byWriter(host, paths.inbox, inbox, LOG_SUFFIX, reading),
      presence,
    }
  }

  return async (host, paths, listing): Promise<FilesRead> => {
    const reading: Reading = { isWhole: true }
    const upper = listing ?? (await listed(host, paths.project.dir))
    const first =
      entryAt(upper, paths.project.dir, paths.sessions, 'dir') === undefined
        ? []
        : await listed(host, paths.dir)
    const project = entryAt(upper, paths.project.dir, paths.project.file, 'file')
    const files = await filesIn(host, paths, first, reading)
    const projectText =
      project === undefined ? undefined : await textOf(host, paths.project.file, project, reading)

    return { ...files, project: projectText, isWhole: reading.isWhole }
  }
}
