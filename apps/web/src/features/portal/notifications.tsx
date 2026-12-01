'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useApi } from '../../components/api-provider'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import { SegmentedControl } from '../../components/segmented-control'
import { LoadingState } from '../../components/states'
import { initials } from '../../components/avatar'
import { useResource } from '../../lib/use-resource'
import { CAPTION, CARD, Group, LIST, PAGE_TITLE, PortalEmpty, ROW, SECTION_TITLE, SHOW_FIRST, StatusText, TEXT_LINK } from './blocks'
import { errorText, noticeView } from './format'
import { usePortal } from './shell'
import type { Notice, Preference } from './types'
import { HiddenLabel, PortalFailure, PortalSignOut, ShowMore, SwitchRow, useShownList } from './ui'

// SC-38 notifications (FR-DIST-008, D-B5-14): three views of one page. Inbox (in-app notices, mark read / all read),
// Email (per optional topic; security, privacy and plan changes always sent), Account (identity, two-step sign-in, sign
// out). The language list has its own page (More › Language); no SMS or PDF downloads. Focus follows the member's
// action: after Mark read it moves to the next notice.

type View = 'inbox' | 'channels' | 'profile'

const TOPICS = ['statement', 'payout', 'dispute', 'security', 'privacy', 'plan_change'] as const
/** Notice kinds whose badge asks for attention (a change to the member's own bank or tax data, a held or returned payout). */
const ATTENTION_BADGES: ReadonlySet<string> = new Set(['blocked', 'held'])

export function NotificationsPage() {
  const { unread, words: { t } } = usePortal()
  const [view, setView] = useState<View>('inbox')
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('notifications.title')}</h1>
      <HiddenLabel>
        <SegmentedControl touch label={t('customers.show')} value={view} onChange={(value) => setView(value === 'channels' ? 'channels' : value === 'profile' ? 'profile' : 'inbox')}
          options={[
            { value: 'inbox', label: unread !== null && unread > 0 ? `${t('notifications.inbox')} (${unread})` : t('notifications.inbox') },
            { value: 'channels', label: t('notifications.channels') },
            { value: 'profile', label: t('notifications.profile') },
          ]} />
      </HiddenLabel>
      {view === 'inbox' && <Inbox />}
      {view === 'channels' && <Channels />}
      {view === 'profile' && <Profile />}
    </>
  )
}

function Inbox() {
  const api = useApi()
  const { words, unread, refresh } = usePortal()
  const { t } = words
  const list = useShownList<Notice[]>('/v1/me/notifications', {}, SHOW_FIRST)
  const [read, setRead] = useState<ReadonlySet<string>>(new Set())
  const [allRead, setAllRead] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // The notice whose title takes focus after an action (a button that unmounts would drop focus to <body>).
  const [focusId, setFocusId] = useState<string | null>(null)
  const titles = useRef(new Map<string, HTMLElement>())
  useEffect(() => {
    if (focusId !== null) titles.current.get(focusId)?.focus()
  }, [focusId])
  async function act(action: () => Promise<void>, after: string | null) {
    setBusy(true)
    setError(null)
    try {
      await action()
      refresh()
      setFocusId(after)
    } catch (failure) {
      setError(errorText(failure, t))
    } finally {
      setBusy(false)
    }
  }
  if (list.first.error !== null) return <PortalFailure error={list.first.error} onRetry={list.first.reload} section />
  if (list.rows === null) return <LoadingState label={t('notifications.loading')} />
  if (list.rows.length === 0) return <PortalEmpty title={t('notifications.empty')}>{t('notifications.empty_text')}</PortalEmpty>
  const rows = list.rows
  const isRead = (notice: Notice) => allRead || notice.read_at !== null || read.has(notice.id)
  const markAll = () => act(async () => {
    await api.post('/v1/me/notifications/read-all')
    setAllRead(true)
  }, rows[0]?.id ?? null)
  const markOne = (id: string, index: number) => act(async () => {
    await api.post(`/v1/me/notifications/${id}/read`)
    setRead((was) => new Set([...was, id]))
  }, rows[index + 1]?.id ?? id)
  return (
    <section aria-label={t('notifications.inbox')} className="flex flex-col gap-space-sm">
      <div className="flex items-center justify-between gap-space-sm">
        <span className={CAPTION} role="status">{unread === null ? '' : unread === 0 || allRead ? t('notifications.all_read') : t('notifications.unread', { count: unread })}</span>
        <Button size="lg" variant="tertiary" loading={busy} disabled={allRead || unread === 0} onClick={markAll}>{t('notifications.mark_all')}</Button>
      </div>
      {error !== null && <p role="alert" className="font-body-md text-body-md text-error">{error}</p>}
      <ul className={LIST} data-testid="card">
        {rows.map((notice, index) => {
          const notView = noticeView(notice, words)
          const done = isRead(notice)
          return (
            <li key={notice.id} className={`${ROW} flex flex-col gap-1`}>
              <div className={`flex items-center gap-space-xs flex-wrap ${CAPTION}`}>
                {!done && <span aria-hidden="true" className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                {ATTENTION_BADGES.has(notView.badge) ? <StatusText tone="attention" label={notView.kind} /> : <span>{notView.kind}</span>}
                <span aria-hidden="true">·</span>
                <span>{words.time(notice.created_at)}</span>
                <span aria-hidden="true">·</span>
                <span className={done ? '' : 'text-primary font-semibold'}>{done ? t('notifications.read') : t('notifications.not_read')}</span>
              </div>
              <h2 ref={(element) => {
                if (element === null) titles.current.delete(notice.id)
                else titles.current.set(notice.id, element)
              }} tabIndex={-1} className={`${SECTION_TITLE} focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}>{notView.title}</h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant break-words">{notView.text}</p>
              <div className="flex items-center justify-between gap-space-sm flex-wrap">
                {notView.href !== null && notView.linkLabel !== null
                  ? <Link href={notView.href} prefetch={false} className={TEXT_LINK}>{notView.linkLabel} <Icon name="chevron_right" size={16} /></Link>
                  : <span />}
                {!done && <Button size="lg" variant="tertiary" disabled={busy} onClick={() => markOne(notice.id, index)} aria-label={t('notifications.mark_read_of', { title: notView.title })}>{t('notifications.mark_read')}</Button>}
              </div>
            </li>
          )
        })}
      </ul>
      <ShowMore list={list} label={t('notifications.more')} count={rows.length} />
    </section>
  )
}

function Channels() {
  const api = useApi()
  const { t } = usePortal().words
  const preferences = useResource<Preference[]>('/v1/me/notification-preferences')
  const [saved, setSaved] = useState<readonly Preference[] | null>(null)
  // A switch moves at once; the server's answer confirms it, a failure puts it back.
  const [pending, setPending] = useState<Readonly<Record<string, boolean>>>({})
  const [error, setError] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  useEffect(() => {
    if (!confirmed) return
    const timer = setTimeout(() => setConfirmed(false), 3000)
    return () => clearTimeout(timer)
  }, [confirmed])
  if (preferences.error !== null) return <PortalFailure error={preferences.error} onRetry={preferences.reload} section />
  const rows = saved ?? preferences.data
  if (rows === null) return <LoadingState label={t('notifications.loading_channels')} />
  async function change(topic: string, email: boolean) {
    setError(null)
    setConfirmed(false)
    setPending((was) => ({ ...was, [topic]: email }))
    try {
      setSaved((await api.put<Preference[]>('/v1/me/notification-preferences', { topic, email })).data)
      setConfirmed(true)
    } catch (failure) {
      setError(errorText(failure, t))
    } finally {
      setPending(({ [topic]: _settled, ...rest }) => rest)
    }
  }
  const words = (topic: string) => {
    const known = TOPICS.find((name) => name === topic)
    return known === undefined ? { label: topic, description: '' } : { label: t(`topic.${known}`), description: t(`topic.${known}.text`) }
  }
  return (
    <>
      <Group title={t('notifications.email')}>
        <p className={`${CAPTION} px-space-xs`}>{t('notifications.email_text')}</p>
        <ul className={LIST}>
          {rows.filter((row) => !row.mandatory).map((row) => (
            <li key={row.topic}>
              <SwitchRow label={words(row.topic).label} description={words(row.topic).description} checked={pending[row.topic] ?? row.email === true}
                onChange={(checked) => void change(row.topic, checked)} />
            </li>
          ))}
        </ul>
        <p role="status" className="px-space-xs min-h-5 font-body-md text-body-md text-tertiary">{confirmed ? t('notifications.saved') : ''}</p>
        {error !== null && <p role="alert" className="px-space-xs font-body-md text-body-md text-error">{error}</p>}
      </Group>
      <Group title={t('notifications.always_sent')}>
        <ul className={LIST}>
          {rows.filter((row) => row.mandatory).map((row) => (
            <li key={row.topic}>
              <SwitchRow label={words(row.topic).label} checked onChange={() => undefined} locked={`${words(row.topic).description} ${t('notifications.always_sent_text')}`} />
            </li>
          ))}
        </ul>
      </Group>
    </>
  )
}

function Profile() {
  const { me, profile, words: { t } } = usePortal()
  const name = profile.display_name ?? me.user.display_name
  const positions = profile.positions.map((position) => position.position_ref).join(', ')
  return (
    <>
      <section aria-label={t('notifications.profile')} className={`${CARD} flex items-center gap-space-sm`}>
        <span aria-hidden="true" className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center text-primary-container font-semibold text-title-md font-title-md shrink-0">
          {initials(name, me.user.email)}
        </span>
        <div className="flex flex-col min-w-0">
          <h2 className={SECTION_TITLE}>{name ?? me.user.email}</h2>
          <span className="font-body-lg text-body-lg text-on-surface-variant break-all">{me.user.email}</span>
          {profile.external_ref !== null && <span className={CAPTION}>{t('notifications.member_ref', { ref: profile.external_ref })}</span>}
          <span className={CAPTION}>{[positions, profile.market.code, profile.market.currency].filter((part) => part !== '').join(' · ')}</span>
        </div>
      </section>
      <Group title={t('notifications.two_step')}>
        <div className={`${CARD} flex flex-col gap-space-xs`}>
          {me.mfa.enrolled
            ? <p className="font-body-lg text-body-lg text-on-surface-variant">{t('notifications.two_step_on')}</p>
            : (
              <>
                <p className="font-body-lg text-body-lg text-on-surface-variant">{t('notifications.two_step_off')}</p>
                <Link href="/signin/enrol?next=/portal/more" prefetch={false} className={`${TEXT_LINK} self-start`}>{t('notifications.two_step_turn_on')} <Icon name="chevron_right" size={16} /></Link>
              </>
            )}
        </div>
      </Group>
      <PortalSignOut />
    </>
  )
}
