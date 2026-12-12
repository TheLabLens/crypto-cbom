import { useRef, useState } from 'react'
import { PageHead, Section } from '../components/ui'
import { useT } from '../i18n'
import { href } from '../router'
import snapshot from './aave.json'
import { ApplicationStars, marketNames as names } from './ApplicationStars'
import './applications.css'

type Asset = {
  address: string
  symbol: string
  oracle: string
  asset?: string
  role?: string
  price?: string
  wrapper?: string
}

const roles: Record<string, string> = {
  principal_token: '本金代币', native_issuer: '原生发行方', liquid_staking: '流动性质押',
  protocol_dollar: '协议美元', governance_token: '治理代币', staking_share: '质押份额',
  wrapped_btc: '包装 BTC', protocol_stablecoin: '协议稳定币',
}
const symbols = new Map(snapshot.markets.flatMap(m => m.assets.map(a => [a.address, a.symbol] as const)))
function underlyingName(address: string) {
  if (address === '0xae7ab96520de3a18e5e111b5eaab095312d7fe84') return 'stETH'
  return symbols.get(address) ?? address.slice(0, 8)
}

const [registration, trace, block] = snapshot.blocks
const featured = ['wstETH', 'USDC', 'cbBTC', 'sUSDe', 'PT-USDG-28MAY2026']

function Address({ value }: { value: string }) {
  return <a className="ap-address" title={value} href={`https://etherscan.io/address/${value}`} target="_blank" rel="noreferrer">
    {value.slice(0, 6)}…{value.slice(-5)} ↗
  </a>
}

export default function Applications() {
  const { lang, t } = useT()
  const zh = lang === 'zh'
  const detail = useRef<HTMLHeadingElement>(null)
  const [market, setMarket] = useState(snapshot.markets[0])
  const [selected, setSelected] = useState('wstETH')
  const [query, setQuery] = useState('')
  const core = market.name === 'core'
  const rank = (a: Asset) => featured.includes(a.symbol) ? featured.indexOf(a.symbol) : featured.length
  const assets: Asset[] = [...market.assets].sort((a, b) => rank(a) - rank(b) || a.symbol.localeCompare(b.symbol))
  const results = assets.filter(a => [a.symbol, a.address, a.asset, a.oracle, a.price].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const current = results.find(a => a.address === selected || a.symbol === selected) ?? results[0]
  const shared = current && assets.filter(a => a.oracle === current.oracle && a !== current)
  const party = current?.role && (zh ? roles[current.role] : current.role.replaceAll('_', ' '))
  const unknown = core ? (zh ? '待核验' : 'Unresolved') : (zh ? '未采集' : 'Outside scope')
  const addressBook = market.source.replace('raw.githubusercontent.com', 'github.com').replace('aave-address-book/', 'aave-address-book/blob/')
  return <div className="page ap">
    <PageHead kicker={`Ethereum Mainnet  /  ${t('page.applications')}`} title={zh ? 'Aave V3 应用依赖' : 'Aave V3 market dependencies'}
      lede={zh ? `${snapshot.markets.length} 个市场登记了 ${symbols.size} 种资产。从 Core 关联项目展开 GitHub 仓库与密码库。`
        : `Explore ${symbols.size} assets across four markets. Follow Core connections to repositories and cryptographic libraries.`} />
    <ApplicationStars open={(m, address) => {
      setMarket(m)
      setQuery('')
      setSelected(address)
      detail.current?.focus({ preventScroll: true })
      detail.current?.scrollIntoView({ block: 'start' })
    }} />
    <h2 ref={detail} tabIndex={-1} className="ap-detail">{zh ? '储备与价格路径' : 'Reserve and price paths'}</h2>
    <div className="ap-tabs">
      {snapshot.markets.map(m => <button key={m.name} aria-pressed={m === market}
        onClick={() => { setMarket(m); setQuery(''); setSelected('wstETH') }}>
        {names[m.name]} <small>{m.count}</small>
      </button>)}
      <a href={`https://etherscan.io/block/${block}`}>#{block.toLocaleString('en-US')} ↗</a>
    </div>
    <div className="ap-explorer">
      <aside>
        <input type="search" aria-label={zh ? '搜索储备' : 'Search reserves'} placeholder={zh ? '搜索资产、项目或地址' : 'Asset, project or address'} value={query} onChange={e => setQuery(e.target.value)} />
        <div className="ap-list" key={market.name + query}>
          {results.map(a => <button key={a.address} aria-pressed={current === a} onClick={() => setSelected(a.address)}>
            {a.symbol}<small>{a.asset ?? ''}</small>
          </button>)}
        </div>
      </aside>
      {current ? <div className="ap-map">
        <div className="ap-caption">
          <a href={href(lang, 'project', 'aave-v3')}>Aave V3 / {names[market.name]} ↗</a>
          <span>{zh ? '登记储备' : 'Reserves'} · {market.count}</span>
        </div>
        <div className="ap-tree">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M16 50 C35 50 31 25 49 25 H84" strokeDasharray={current.asset ? undefined : "4 5"} stroke="var(--accent)" />
            <path d="M16 50 C35 50 31 75 49 75" stroke="var(--ev-dep)" />
            <path d="M49 75 H84" strokeDasharray={current.price ? undefined : "4 5"} stroke="var(--ev-dep)" />
          </svg>
          <div className="ap-root">
            <small>{zh ? '储备资产' : 'Reserve'}</small>
            <strong>{current.symbol}</strong><Address value={current.address} />
          </div>
          <div>
            <small>{zh ? '资产关系' : 'Asset role'}</small>
            <strong>{party || unknown}</strong>
            {current.wrapper && <a href={`https://etherscan.io/address/${current.wrapper}`}>{zh ? '底层' : 'Underlying'} · {underlyingName(current.wrapper)} ↗</a>}
          </div>
          <div><small>{zh ? '关联项目或机构' : 'Project or issuer'}</small><strong>{current.asset ?? unknown}</strong></div>
          <div className="ap-price"><small>{zh ? '一级价格源' : 'Price source'}</small><Address value={current.oracle} /></div>
          <div className="ap-price"><small>{zh ? '价格服务' : 'Feed provider'}</small><strong>{current.price ?? unknown}</strong></div>
        </div>
        <div className="ap-foot">
          {shared.length ? <>{zh ? '共用该价格源' : 'Same price source'} {shared.map(a =>
            <button key={a.address} onClick={() => { setQuery(''); setSelected(a.address) }}>{a.symbol} ↗</button>)}</> :
            (zh ? '本市场中，只有该资产使用此一级价格源。' : 'This price source is unique to this reserve in the market.')}
        </div>
      </div> : <div className="ap-empty">{zh ? '未找到储备，请更换关键词。' : 'No matches. Try another search.'}</div>}
    </div>
    <p className="ap-note">{core
      ? (zh ? `Core 已核验 ${assets.filter(a => a.asset).length} 项资产归属、${assets.filter(a => a.price).length} 项价格服务。深层路径取自区块 ${trace}，储备符号参考区块 ${registration}，图中展示配置关系。`
        : `Core has ${assets.filter(a => a.asset).length} verified asset affiliations and ${assets.filter(a => a.price).length} feed attributions. Configuration paths use block ${trace}, symbols use ${registration}.`)
      : (zh ? '该市场已核实储备地址与一级价格源。资产归属及深层价格服务仅在 Core 开展核验。' : 'Reserve addresses and price sources are verified here. Deeper attribution covers Core only.')}</p>
    <Section title={zh ? '市场合约' : 'Market contracts'} aside={<a className="btn" href={addressBook}>{zh ? '地址簿' : 'Address book'} ↗</a>}>
      {market.contracts.map(c => <div key={c.role} className="ap-contract">
        <span>{c.role.replaceAll('_', ' ')}</span><Address value={c.address} />
        {c.implementation && <span>{zh ? '实现' : 'Implementation'} → <Address value={c.implementation} /></span>}
      </div>)}
    </Section>
  </div>
}
