import type { FishPaneErrorCode } from '../../../src/shared/errors'

export class EngineError extends Error {
  readonly code: FishPaneErrorCode

  constructor(code: FishPaneErrorCode, cause?: unknown) {
    super(code, cause === undefined ? undefined : { cause })
    this.name = 'EngineError'
    this.code = code
  }
}
