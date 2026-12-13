import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { profileId } from '../shared/projects'
const selected = () => path.join(app.getPath('userData'), 'active-profile')
export function active() {
  return fs.existsSync(selected())
    ? profileId(fs.readFileSync(selected(), 'utf8'))
    : 'default'
}
export function profileDir() {
  const id = active(),
    root = app.getPath('userData')
  return id === 'default' ? root : path.join(root, 'projects', id)
}
export function selectProfile(id: string) {
  const tmp = selected() + '.tmp'
  fs.writeFileSync(tmp, profileId(id))
  fs.renameSync(tmp, selected())
}
