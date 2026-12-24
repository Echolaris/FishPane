import * as assert from 'node:assert'
import * as vscode from 'vscode'

const COMMANDS = [
  'fishpane.openFile',
  'fishpane.addFile',
  'fishpane.addLibraryFolder',
  'fishpane.refreshBooks',
  'fishpane.removeBook',
  'fishpane.relocateBook',
  'fishpane.openInSidebar',
  'fishpane.openInEditor',
  'fishpane.focusReader',
  'fishpane.nextPage',
  'fishpane.previousPage',
  'fishpane.toggleFlow',
  'fishpane.toggleDive',
  'fishpane.goBack',
  'fishpane.goForward',
]

describe('FishPane extension', () => {
  it('activates and registers all commands', async () => {
    const extension = vscode.extensions.getExtension('fishpane.fishpane')
    assert.ok(extension, 'extension should be installed')
    await extension.activate()
    assert.strictEqual(extension.isActive, true)
    const registered = await vscode.commands.getCommands(true)
    for (const command of COMMANDS) {
      assert.ok(registered.includes(command), `${command} should be registered`)
    }
  })

  it('contributes bookshelf, reader and custom editors', () => {
    const extension = vscode.extensions.getExtension('fishpane.fishpane')
    assert.ok(extension)
    const pkg = extension.packageJSON as {
      contributes?: {
        views?: Record<string, { id: string }[]>
        customEditors?: { viewType: string }[]
      }
    }
    const views = pkg.contributes?.views?.fishpane ?? []
    assert.deepStrictEqual(
      views.map((view) => view.id),
      ['fishpane.books', 'fishpane.reader'],
    )
    assert.deepStrictEqual(
      pkg.contributes?.customEditors?.map((editor) => editor.viewType),
      ['fishpane.epub', 'fishpane.pdf', 'fishpane.text'],
    )
  })

  it('reads and updates FishPane configuration', async () => {
    const config = vscode.workspace.getConfiguration('fishpane')
    const original = config.get<unknown>('language', 'auto')
    try {
      await config.update('language', 'zh-CN', vscode.ConfigurationTarget.Global)
      assert.strictEqual(vscode.workspace.getConfiguration('fishpane').get('language'), 'zh-CN')
      await config.update('language', 'auto', vscode.ConfigurationTarget.Global)
      assert.strictEqual(vscode.workspace.getConfiguration('fishpane').get('language'), 'auto')
    } finally {
      await config.update('language', original, vscode.ConfigurationTarget.Global)
    }
  })

  it('runs navigation and maintenance commands without arguments', async () => {
    await vscode.commands.executeCommand('fishpane.refreshBooks')
    await vscode.commands.executeCommand('fishpane.nextPage')
    await vscode.commands.executeCommand('fishpane.previousPage')
    await vscode.commands.executeCommand('fishpane.toggleFlow')
    await vscode.commands.executeCommand('fishpane.toggleDive')
  })
})
