import {AssetLoad,AssetLoadLoadingState,engine,LoadingState} from '@dcl/sdk/ecs'

export function preloadSdkTextures(paths: string[]) {
  const request = engine.addEntity()
  const pending = new Set(paths)
  AssetLoad.create(request, {assets: paths})

  return (path: string) => {
    if (pending.has(path)) {
      for (const {asset,currentState} of AssetLoadLoadingState.get(request)) {
        if (currentState === LoadingState.FINISHED) pending.delete(asset)
      }
    }
    return !pending.has(path)
  }
}
