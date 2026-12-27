import type { Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { providerNames, type PixLunaConfig } from './types'

const keyPair = (properties: Record<string, z>) => z.object(properties)
const provider = z.union(providerNames.map((name) => z.const(name)))

type EditableKey =
  | 'isR18'
  | 'r18P'
  | 'excludeAI'
  | 'isProxy'
  | 'proxyHost'
  | 'baseUrl'
  | 'maxConcurrency'
  | 'defaultSourceProvider'
  | 'apiDelay'
  | 'showTags'

export type PixLunaEditableConfig = Pick<PixLunaConfig, EditableKey> & { pixiv: { userId: string } }
export type PixLunaConfigPatch = Partial<Pick<PixLunaConfig, EditableKey>> & {
  pixiv?: { userId?: string }
}

export type LiveConfig = Omit<PixLunaConfig, EditableKey | 'pixiv'> & {
  [K in EditableKey]: Volatile<PixLunaConfig[K]>
} & { pixiv: { phpSESSID: string; userId: Volatile<string> } }

export const Config = z.object({
  isR18: z.boolean().default(false).description('是否允许返回 R18 内容').volatile(),
  r18P: z.percent().default(0.1).min(0).max(1).description('R18 内容出现概率').volatile(),
  excludeAI: z.boolean().default(false).description('是否排除 AI 生成作品').volatile(),
  isProxy: z.boolean().default(false).description('是否使用代理').volatile(),
  proxyHost: z.string().default('http://127.0.0.1:7890').description('代理服务器地址').volatile(),
  baseUrl: z.string().default('i.pixiv.re').description('Pixiv 图片反代域名').volatile(),
  maxConcurrency: z
    .number()
    .default(1)
    .min(1)
    .max(10)
    .step(1)
    .description('最大并发请求数')
    .volatile(),
  defaultSourceProvider: z
    .array(provider)
    .default(['lolicon'])
    .description('默认图片来源')
    .volatile(),
  apiDelay: z
    .number()
    .default(1600)
    .min(0)
    .max(10000)
    .step(1)
    .description('请求间隔（毫秒）')
    .volatile(),
  showTags: z.boolean().default(true).description('是否在结果中显示标签').volatile(),
  pixiv: z
    .object({
      phpSESSID: z.string().default('').role('secret'),
      userId: z.string().default('').volatile()
    })
    .default({}),
  danbooru: z
    .object({
      keyPairs: z
        .array(keyPair({ login: z.string(), apiKey: z.string().role('secret') }))
        .default([])
    })
    .default({ keyPairs: [] }),
  e621: z
    .object({
      keyPairs: z
        .array(keyPair({ login: z.string(), apiKey: z.string().role('secret') }))
        .default([])
    })
    .default({ keyPairs: [] }),
  gelbooru: z
    .object({
      keyPairs: z
        .array(keyPair({ apiKey: z.string().role('secret'), userId: z.string().default('') }))
        .default([])
    })
    .default({ keyPairs: [] }),
  lolibooru: z
    .object({
      keyPairs: z
        .array(keyPair({ login: z.string(), password: z.string().role('secret') }))
        .default([])
    })
    .default({ keyPairs: [] }),
  sankaku: z
    .object({
      keyPairs: z
        .array(
          keyPair({
            login: z.string(),
            password: z.string().role('secret'),
            tokenType: z.string().default('Bearer'),
            accessToken: z.string().default('').role('secret')
          })
        )
        .default([])
    })
    .default({ keyPairs: [] }),
  konachan: z
    .object({
      keyPairs: z
        .array(keyPair({ login: z.string(), password: z.string().role('secret') }))
        .default([])
    })
    .default({ keyPairs: [] }),
  yande: z
    .object({
      keyPairs: z
        .array(keyPair({ login: z.string(), password: z.string().role('secret') }))
        .default([])
    })
    .default({ keyPairs: [] })
}) as z<Partial<PixLunaConfig>, LiveConfig>

export function readConfig(config: LiveConfig): PixLunaConfig {
  return {
    ...config,
    isR18: config.isR18.get(),
    r18P: config.r18P.get(),
    excludeAI: config.excludeAI.get(),
    isProxy: config.isProxy.get(),
    proxyHost: config.proxyHost.get(),
    baseUrl: config.baseUrl.get(),
    maxConcurrency: config.maxConcurrency.get(),
    defaultSourceProvider: [...config.defaultSourceProvider.get()],
    apiDelay: config.apiDelay.get(),
    showTags: config.showTags.get(),
    pixiv: { phpSESSID: config.pixiv.phpSESSID, userId: config.pixiv.userId.get() }
  }
}
