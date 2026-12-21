/** Guarded filesystem primitives shared by the LZX project, metadata, record and settings owners. */
import { constants } from 'node:fs'
import { open, mkdir, lstat, writeFile, rename, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

/** A refused file operation; codes are consumed by the localized desktop client. */
export class SiminFileError extends Error {
  /**
   * Describe a refused filesystem operation.
   * @param code - stable client error code.
   * @param status - HTTP response status.
   */
  constructor(readonly code: string, readonly status = 400) { super(code) }
}

/**
 * Identify an absent path.
 * @param error - caught filesystem error.
 * @returns whether the error is ENOENT.
 */
export function siminMissing(error: unknown): boolean { return error instanceof Error && 'code' in error && error.code === 'ENOENT' }
/**
 * Identify an existing destination.
 * @param error - caught filesystem error.
 * @returns whether the error is EEXIST.
 */
export function siminExists(error: unknown): boolean { return error instanceof Error && 'code' in error && error.code === 'EEXIST' }

/**
 * Read a regular file without following a final symbolic link.
 * @param path - absolute path.
 * @param limit - largest accepted size in bytes.
 * @returns the file bytes; oversized or non-regular files refuse with `unsupportedFile`.
 */
export async function siminRegularBytes(path: string, limit: number): Promise<Buffer> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const info = await file.stat()
    if (!info.isFile() || info.size > limit) throw new SiminFileError('unsupportedFile')
    return await file.readFile()
  } finally { await file.close() }
}
/**
 * Read a regular UTF-8 text file without following a final symbolic link.
 * @param path - absolute path.
 * @returns text up to 2 MB; binary content refuses with `unsupportedFile`.
 */
export async function siminRegularText(path: string): Promise<string> {
  const text = (await siminRegularBytes(path, 2_000_000)).toString('utf8')
  if (text.includes('\0')) throw new SiminFileError('unsupportedFile')
  return text
}
/**
 * Read a JSON metadata file when it exists.
 * @param path - absolute path.
 * @returns the parsed value, or undefined only for absence.
 */
export async function siminReadJson(path: string): Promise<unknown> {
  try { return JSON.parse(await siminRegularText(path)) } catch (error: unknown) {
    if (siminMissing(error)) return undefined
    if (error instanceof SyntaxError) throw new SiminFileError('invalidData')
    throw error
  }
}
/**
 * Create or validate private directories one component at a time; no component may be a link.
 * @param parent - existing real directory.
 * @param segments - validated child components.
 * @returns the innermost directory path.
 */
export async function siminPrivateDirectory(parent: string, ...segments: string[]): Promise<string> {
  let path = parent
  for (const segment of segments) {
    path = join(path, segment)
    try { await mkdir(path, { mode: 0o700 }) } catch (error: unknown) { if (!siminExists(error)) throw error }
    const info = await lstat(path)
    if (info.isSymbolicLink() || !info.isDirectory()) throw new SiminFileError('invalidData')
  }
  return path
}
/**
 * Replace one file atomically through an exclusive private temporary file.
 * @param dir - real target directory.
 * @param name - target file name.
 * @param data - complete new content.
 */
export async function siminWriteAtomic(dir: string, name: string, data: string): Promise<void> {
  const temporary = join(dir, `.simin-${randomUUID()}.tmp`)
  await writeFile(temporary, data, { flag: 'wx', mode: 0o600 })
  try { await rename(temporary, join(dir, name)) } catch (error: unknown) {
    try { await unlink(temporary) } catch (cleanup: unknown) { void cleanup /* the rename failure is the reported error */ }
    throw error
  }
}
/**
 * Narrow a parsed JSON value to a plain object.
 * @param value - parsed JSON.
 * @returns the object; arrays and primitives refuse with `invalidData`.
 */
export function siminObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SiminFileError('invalidData')
  return value as Record<string, unknown>
}
