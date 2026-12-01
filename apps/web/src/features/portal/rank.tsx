import Link from 'next/link'
import { Banner } from '../../components/banner'
import { LinkButton } from '../../components/button'
import { ApiError } from '../../lib/api'
import { CAPTION, ClosedNotice, Failure, Group, LIST, MoreLink, PAGE_TITLE, PortalEmpty, ROW, SECTION_TITLE, SHOW_FIRST, StatusText } from './blocks'
import { keyLabel, paidAsText, rankText, requirementText, type L10n } from './format'
import { portalSession, serverList, settle, shownCount } from './i18n/server'
import type { PortalProfile, RankPeriod, RankRequirement, RankStatus } from './types'

// SC-19 rank status, server-rendered (FR-DIST-003, D-B5-09, D-BM-12): paid-as rank and titles per committed period of
// one own position, what the current rank requires (measured value against the requirement, met / not met / not
// measured, texts in the effective locale from the API), one "Not final" row for a calculated open period, and a
// scheduled plan change. The position switch and "Show more" are links (both work without scripts). Never money,
// streaks, next ranks, progress or gaps, or named legs. "Not met" is a plain fact of this period, not a penalty.

export interface RankQuery {
  readonly position_id?: string | string[]
  readonly shown?: string | string[]
}

export async function RankPage({ query }: { readonly query: RankQuery }) {
  const session = await portalSession()
  if (session instanceof ApiError) return null
  const { profile, words } = session
  const { t } = words
  if (profile.terminated) return <><h1 className={PAGE_TITLE}>{t('nav.rank')}</h1><ClosedNotice t={t} /></>
  const asked = Array.isArray(query.position_id) ? query.position_id[0] : query.position_id
  const positionId = profile.positions.find((position) => position.id === asked)?.id ?? profile.positions[0]?.id
  const shown = shownCount(query.shown, SHOW_FIRST)
  const list = await settle(serverList<RankStatus, RankPeriod>('/v1/me/rank', { position_id: positionId }, shown, (data) => data.periods))
  const href = (count: number) => `/portal/rank?${new URLSearchParams({ ...(positionId === undefined ? {} : { position_id: positionId }), shown: String(count) })}`
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('nav.rank')}</h1>
      {profile.positions.length > 1 && <PositionSwitch profile={profile} positionId={positionId} words={words} />}
      {list instanceof ApiError
        ? <Failure error={list} t={t} retry={<LinkButton href={href(shown)} size="lg">{t('common.try_again')}</LinkButton>} />
        : <RankView status={list.data} rows={list.rows} more={list.more ? href(shown + SHOW_FIRST) : null} profile={profile} words={words} />}
    </>
  )
}

/** One link per own position (works without scripts) as a segmented row; the shown one is current. */
function PositionSwitch({ profile, positionId, words }: { readonly profile: PortalProfile; readonly positionId: string | undefined; readonly words: L10n }) {
  return (
    <nav aria-label={words.t('rank.position')} className="flex flex-wrap w-full bg-surface-container-high p-1 rounded-lg gap-1">
      {profile.positions.map((position) => {
        const current = position.id === positionId
        return (
          <Link key={position.id} href={`/portal/rank?position_id=${position.id}`} prefetch={false} aria-current={current ? 'page' : undefined}
            className={`flex-1 min-w-24 min-h-11 px-2 rounded-md flex items-center justify-center font-body-lg text-body-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${current ? 'bg-surface text-primary font-semibold shadow-sm' : 'text-secondary font-medium hover:text-on-surface'}`}>
            {position.position_ref}
          </Link>
        )
      })}
    </nav>
  )
}

function RankView({ status, rows, more, profile, words }: {
  readonly status: RankStatus
  readonly rows: readonly RankPeriod[]
  readonly more: string | null
  readonly profile: PortalProfile
  readonly words: L10n
}) {
  const { t } = words
  const volume = (minor: string) => words.volume(minor, profile.market.minor_unit)
  const newest = rows.find((row) => row.final)
  return (
    <>
      {status.transition_notice !== null && (
        <Banner tone="info" title={t('notice.plan.change_scheduled.title')}>{t('notice.plan.change_scheduled.text', { at: words.day(status.transition_notice.effective_from) })}</Banner>
      )}
      {newest === undefined && rows.length === 0
        ? <PortalEmpty heading="h2" title={t('rank.no_period')}>{t('rank.no_period_text')}</PortalEmpty>
        : (
          <section aria-labelledby="rank-title" data-testid="card" className="bg-primary text-on-primary rounded-xl p-space-md shadow-md flex flex-col gap-space-sm">
            <span className="font-body-md text-body-md">
              {status.position.position_ref}{newest === undefined ? '' : ` · ${words.period(newest.period.starts_at, newest.period.ends_at)}`}
            </span>
            <div className="flex flex-col">
              <h2 id="rank-title" className="font-body-md text-body-md">{t('rank.paid_as')}</h2>
              <span className="font-display text-display font-bold tracking-tight break-words">{newest === undefined ? t('rank.no_period') : rankText(newest.paid_as, t)}</span>
            </div>
            {newest !== undefined && (
              <dl className="grid grid-cols-2 gap-space-sm pt-space-sm border-t border-on-primary/20">
                <div className="flex flex-col min-w-0">
                  <dt className="font-body-md text-body-md">{t('rank.highest_title')}</dt>
                  <dd className="font-body-lg text-body-lg font-semibold break-words">{rankText(newest.titles, t)}</dd>
                </div>
                <div className="flex flex-col min-w-0">
                  <dt className="font-body-md text-body-md">{t('rank.grace_used')}</dt>
                  <dd className="font-body-lg text-body-lg font-semibold break-words">{graceText(newest, words)}</dd>
                </div>
              </dl>
            )}
          </section>
        )}
      {status.requirements.map((requirement) => <Requirements key={`${requirement.ladder}-${requirement.rank}`} requirement={requirement} volume={volume} words={words} />)}
      {rows.length > 0 && (
        <Group title={t('rank.history')}>
          <ul className={LIST}>
            {rows.map((row) => (
              <li key={`${row.period.id}-${row.final}`} className={`${ROW} flex flex-col gap-0.5`}>
                <div className="flex items-baseline justify-between gap-space-sm flex-wrap">
                  <span className={SECTION_TITLE}>{words.period(row.period.starts_at, row.period.ends_at)}</span>
                  <StatusText tone={row.final ? 'good' : 'progress'} label={row.final ? t('rank.final') : t('rank.not_final')} />
                </div>
                <span className="font-body-lg text-body-lg text-on-surface">{paidAsText(row.paid_as, t)}</span>
                {row.measures.length > 0 && <span className={`${CAPTION} break-words`}>{row.measures.map((m) => `${keyLabel(m.measure, t)} ${volume(m.value)}`).join(' · ')}</span>}
              </li>
            ))}
          </ul>
          {more !== null && <MoreLink href={more} label={t('rank.more_periods')} t={t} />}
        </Group>
      )}
    </>
  )
}

function graceText(row: RankPeriod, words: L10n): string {
  const used = (row.grace_used ?? []).filter((g) => g.periods > 0)
  return used.length === 0 ? words.t('rank.grace_none') : used.map((g) => `${keyLabel(g.ladder, words.t)}: ${g.periods}`).join(' · ')
}

function Requirements({ requirement, volume, words }: { readonly requirement: RankRequirement; readonly volume: (minor: string) => string; readonly words: L10n }) {
  const { t } = words
  const grace = requirement.grace
  const held = requirement.status === 'held'
    ? t('rank.held')
    : grace === undefined ? t('rank.held_by_grace') : t('rank.held_by_grace_of', { used: grace.used, of: grace.of })
  return (
    <Group title={t('rank.requires', { rank: requirement.rank })} aside={<StatusText tone={requirement.status === 'held' ? 'good' : 'attention'} label={held} />}>
      <ul className={LIST}>
        {requirement.items.map((item, index) => (
          <li key={index} className={`${ROW} flex flex-col gap-0.5`}>
            <div className="flex items-baseline justify-between gap-space-sm flex-wrap">
              <span className="font-body-lg text-body-lg font-semibold text-on-surface min-w-0 break-words">{requirementText(item, t)}</span>
              <StatusText tone={item.met === true ? 'good' : 'neutral'} label={item.met === true ? t('rank.met') : item.met === false ? t('rank.not_met') : t('rank.not_measured')} />
            </div>
            {item.kind === 'measure' && item.required !== undefined && (
              <span className={CAPTION}>{t('rank.measured', { measured: item.measured == null ? '—' : volume(item.measured), required: volume(item.required) })}</span>
            )}
            {item.kind === 'legs' && item.required !== undefined && <span className={CAPTION}>{t('rank.legs_required', { required: item.required })}</span>}
          </li>
        ))}
      </ul>
    </Group>
  )
}
