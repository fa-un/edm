import path from 'node:path';
import { lstat } from 'node:fs/promises';
import { chmodSync, closeSync, lstatSync, mkdirSync, openSync, unlinkSync, writeSync } from 'node:fs';

export function acquireProfileOperationLock(profileDir) {
  const profileRoot = path.dirname(profileDir);
  mkdirSync(profileRoot, { recursive: true, mode: 0o700 });
  const rootInfo = lstatSync(profileRoot);
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error('profile_root_invalid');
  chmodSync(profileRoot, 0o700);

  const lockPath = `${profileDir}.operation-lock`;
  let descriptor;
  try {
    descriptor = openSync(lockPath, 'wx', 0o600);
  } catch (error) {
    if (error?.code === 'EEXIST') throw new Error('profile_operation_in_progress');
    throw new Error('profile_operation_lock_failed');
  }
  try {
    writeSync(descriptor, `${process.pid}\n`);
  } catch {
    closeSync(descriptor);
    unlinkSync(lockPath);
    throw new Error('profile_operation_lock_failed');
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    closeSync(descriptor);
    try {
      unlinkSync(lockPath);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw new Error('profile_operation_lock_release_failed');
    }
  };
}

export async function assertProfileStopped(profileDir) {
  try {
    await lstat(path.join(profileDir, 'SingletonLock'));
  } catch (error) {
    if (error?.code === 'ENOENT') return;
    throw new Error('profile_lock_check_failed');
  }
  throw new Error('profile_in_use');
}
