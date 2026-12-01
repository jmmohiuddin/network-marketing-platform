'use client'

import { useState } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { CARD, PAGE_TITLE, SECTION_TITLE } from './blocks'
import { errorText } from './format'
import type { Locale } from './i18n'
import { usePortal } from './shell'
import { RadioRow } from './ui'

// SC-38 view 3 language (D-BM-11, C-BM-16): the locales the participant's market offers as a radio list of endonyms,
// the current one selected. Choosing one saves it at once (PUT /v1/me/locale) and the server-rendered portal renders
// again in it; the list and its endonyms do not move, so a member can always find their way back. Formats follow the
// language and the currency is the market's: no currency or date-format selector. Choosing the language that is shown
// saves it too: me.locale may come from Accept-Language with nothing saved, and e-mails follow only the saved choice.

export function LanguagePage() {
  const api = useApi()
  const { me, words, refresh } = usePortal()
  const { t, locale } = words
  const [chosen, setChosen] = useState<Locale>(me.locale)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [saved, setSaved] = useState<Locale | null>(null)
  // The language's name in the portal's language under its endonym ("Deutsch" / "German"), when it differs.
  const names = new Intl.DisplayNames([locale], { type: 'language' })
  async function choose(next: Locale) {
    if (busy) return
    const before = chosen
    setChosen(next)
    setBusy(true)
    setFailure(null)
    setSaved(null)
    try {
      await api.put('/v1/me/locale', { locale: next })
      setSaved(next)
      refresh()
    } catch (error) {
      setChosen(before)
      setFailure(error)
    } finally {
      setBusy(false)
    }
  }
  const savedLabel = saved === null ? null : me.locales.find((option) => option.code === saved)?.label ?? saved
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('language.title')}</h1>
      <div className={`${CARD} flex flex-col gap-space-sm`} data-testid="card">
        <fieldset className="flex flex-col gap-space-xs min-w-0" aria-busy={busy || undefined}>
          <legend className="flex flex-col gap-space-xxs mb-space-sm">
            <span className={SECTION_TITLE}>{t('language.heading')}</span>
            <span className="font-body-lg text-body-lg text-on-surface-variant">{t('language.text')}</span>
          </legend>
          {me.locales.map((option) => {
            const name = names.of(option.code)
            // A click chooses it, also on the language that is already shown (a change event would not fire for that one).
            return (
              <RadioRow key={option.code} lang={option.code} name="portal-locale" value={option.code} checked={option.code === chosen}
                label={option.label} helper={name !== undefined && name !== option.label ? <span lang={locale}>{name}</span> : undefined}
                onChange={() => undefined} onClick={() => void choose(option.code)} />
            )
          })}
        </fieldset>
        {failure !== null && <Banner tone="danger" title={t('language.not_saved')}>{errorText(failure, t)}</Banner>}
        <p role="status" className="font-body-lg text-body-lg text-on-surface min-h-6">{savedLabel === null ? '' : t('language.saved', { language: savedLabel })}</p>
      </div>
    </>
  )
}
