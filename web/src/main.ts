import './style.css'

type Kind = 'project' | 'crypto_lib' | 'algorithm'
interface Vertex {
  id: string; type: Kind; name: string; category?: string; pkg_ecosystem?: string
  primitive?: string; family?: string; risk_tags?: string; math_assumption?: string
  description?: string; standard_ref?: string; repo_url?: string; website_url?: string
  docs_url?: string; repositories?: string[]; quantum_status?: string
}
interface Edge {
  id: number; source: string; target: string; type: string; dep_type?: string
  evidence_url?: string; notes?: string; manifest_path?: string; module_or_feature?: string
  confidence?: string; usage_context?: string
}
interface Lens {
  lens_id: string; title: string; description: string; theme: string; sql: string
  nodes: string[]; edges: number[]; seeds: {id: string; reason: string}[]
}
interface Graph { projects: Vertex[]; crypto_libs: Vertex[]; algorithms: Vertex[]; edges: Edge[] }
const kinds: Kind[] = ['project','crypto_lib','algorithm']
const labels = {project:'项目',crypto_lib:'加密库',algorithm:'算法原语'}
const languages: Record<string,string> = {cargo:'Rust',golang:'Go',npm:'JavaScript / TypeScript',pypi:'Python',cpp:'C++',solidity:'Solidity'}
const relations: Record<string,string> = {claims_algo:'文档声明',implements_algo:'实现映射',uses_lib:'项目依赖'}
const el = <T extends HTMLElement = HTMLElement>(id:string) => document.getElementById(id) as T
function tag<K extends keyof HTMLElementTagNameMap>(type:K, text = '', cls = '') {
  const x = document.createElement(type)
  x.textContent = text
  x.className = cls
  return x
}
function button(text:string, action:()=>void, cls='') {
  const b = tag('button',text,cls)
  b.onclick = action
  return b
}
function paginated<T>(parent:HTMLElement, items:T[], size:number, build:(item:T)=>HTMLElement) {
  const list=tag('div'), controls=tag('div','','pager')
  parent.append(list,controls)
  let page=0
  function show() {
    list.replaceChildren(...items.slice(page*size,(page+1)*size).map(build))
    if (items.length<=size) return
    const previous=button('上一页',()=>{page--; show()}), next=button('下一页',()=>{page++; show()})
    previous.disabled=page===0; next.disabled=(page+1)*size>=items.length
    controls.replaceChildren(previous,tag('span',(page+1)+' / '+Math.ceil(items.length/size)),next)
  }
  show()
}
function language(n:Vertex) { return languages[n.pkg_ecosystem ?? ''] ?? n.pkg_ecosystem ?? '' }
function subtitle(n:Vertex) { return n.category || language(n) || [n.family,n.primitive].filter(Boolean).join(' / ') }
function styleOf(e:Edge) {
  if (e.type === 'claims_algo') return 'claim'
  if (e.dep_type === 'transitive') return 'transitive'
  if (e.dep_type && !['direct','ast_confirmed'].includes(e.dep_type)) return 'other'
  return 'direct'
}
async function read<T>(name:string):Promise<T> {
  const r = await fetch(import.meta.env.BASE_URL + 'data/' + name + '.json')
  if (!r.ok) throw Error(r.statusText)
  return r.json()
}
function explore(graph:Graph, lenses:Lens[]) {
  const all = [...graph.projects,...graph.crypto_libs,...graph.algorithms]
  const byId = new Map(all.map(n=>[n.id,n]))
  const incoming = new Map<string,Edge[]>(), outgoing = new Map<string,Edge[]>()
  function index(map:Map<string,Edge[]>, id:string, e:Edge) {
    if (!map.has(id)) map.set(id,[])
    map.get(id)!.push(e)
  }
  for (const e of graph.edges) { index(incoming,e.target,e); index(outgoing,e.source,e) }
  function walk(ids:string[], direction:'up'|'down') {
    const nodes = new Set(ids), edges = new Set<number>(), todo = [...nodes]
    while (todo.length) {
      const id = todo.pop()!
      for (const e of (direction==='up'?incoming:outgoing).get(id) ?? []) {
        const next = direction==='up'?e.source:e.target
        edges.add(e.id)
        if (!nodes.has(next)) { nodes.add(next); todo.push(next) }
      }
    }
    return {nodes,edges}
  }
  function lineage(ids:string[]) {
    const up = walk(ids,'up'), down = walk(ids,'down')
    return {nodes:new Set([...up.nodes,...down.nodes]),edges:new Set([...up.edges,...down.edges])}
  }
  // Count distinct neighbors so multiple lockfiles do not inflate a node's rank.
  const degree = new Map(all.map(n => [n.id, new Set([
    ...(incoming.get(n.id) ?? []).map(e => e.source),
    ...(outgoing.get(n.id) ?? []).map(e => e.target),
  ]).size]))
  all.sort((a,b) => degree.get(b.id)! - degree.get(a.id)! || a.name.localeCompare(b.name))
  const searchable = all.map(node => ({node, key:(node.name+' '+node.id).toLowerCase()}))
  const lensData = new Map(lenses.map(l => [l, {
    roots:new Set(l.seeds.map(s=>s.id)), nodes:new Set(l.nodes), edges:new Set(l.edges),
  }]))
  let selected:Vertex|undefined, lens:Lens|undefined, focused=false
  let trace:ReturnType<typeof lineage>|undefined
  let pageSize=8
  const pages=[0,0,0]
  const search=el<HTMLInputElement>('search'), category=el<HTMLSelectElement>('category'), lang=el<HTMLSelectElement>('language')
  function options(select:HTMLSelectElement, values:string[]) {
    for (const v of [...new Set(values)].filter(Boolean).sort()) select.add(new Option(v,v))
  }
  options(category,graph.projects.map(n=>n.category??'')); options(lang,graph.crypto_libs.map(language))
  const totals=el('totals')
  for (const k of kinds) {
    const item=tag('div','',k); item.append(tag('b',String(all.filter(n=>n.type===k).length)),tag('span',labels[k])); totals.append(item)
  }
  function resetPages() { pages.fill(0); render() }
  const results=el('matches')
  function closeSearch() { search.value=''; results.replaceChildren(); results.hidden=true }
  function select(n:Vertex, fromSearch=false) {
    if (fromSearch) { focused=true; category.value=''; lang.value='' }
    closeSearch(); selected=n; lens=undefined; trace=lineage([n.id]); resetPages()
  }
  function activate(l?:Lens) {
    closeSearch(); lens=l; selected=undefined; focused=false; trace=l && lensData.get(l); resetPages()
  }
  const lensButtons=[button('全图',()=>activate()),...lenses.map(l=>{
    const b=button(l.title+' ('+lensData.get(l)!.roots.size+')',()=>activate(l))
    b.dataset.theme=l.theme
    return b
  })]
  el('lenses').append(...lensButtons)
  let matches: Vertex[]=[]
  search.oninput=()=>{
    const q=search.value.trim().toLowerCase()
    results.replaceChildren(); results.hidden=!q; matches=[]
    if (!q) return
    matches=searchable.filter(item=>item.key.includes(q)).map(item=>item.node)
    const exact=(n:Vertex)=>n.id.toLowerCase()===q || n.name.toLowerCase()===q
    matches.sort((a,b)=>Number(exact(b))-Number(exact(a)))
    results.append(tag('small',matches.length+' 个搜索结果'))
    paginated(results,matches,8,n=>button(labels[n.type]+' · '+n.name,()=>select(n,true),'result'))
  }
  search.onkeydown=e=>{
    if (e.key==='Enter' && !results.hidden && matches.length) { e.preventDefault(); select(matches[0],true) }
    if (e.key==='Escape') closeSearch()
  }
  for (const input of [category,lang]) input.oninput=resetPages
  el<HTMLSelectElement>('limit').onchange=e=>{
    pageSize=Number((e.target as HTMLSelectElement).value); resetPages()
  }
  const focus=el<HTMLButtonElement>('focus')
  focus.onclick=()=>{focused=!focused; resetPages()}
  const board=el('board'), wires=document.querySelector<SVGSVGElement>('#wires')!
  let cards=new Map<string,HTMLElement>(), highlights:Set<number>|undefined
  function draw() {
    const box=board.getBoundingClientRect(), paths=document.createDocumentFragment()
    const boxes=new Map([...cards].map(([id,b])=>[id,b.getBoundingClientRect()]))
    // Parallel evidence records share one visible curve per relation style.
    const curves=new Map<string,{e:Edge; active:boolean}>()
    for (const id of boxes.keys()) {
      for (const e of outgoing.get(id) ?? []) {
        if (!boxes.has(e.target)) continue
        const active=!!highlights?.has(e.id)
        if (highlights && !active) continue
        const key=JSON.stringify([id,e.target,styleOf(e)])
        if (!curves.has(key)) curves.set(key,{e,active})
      }
    }
    for (const {e,active} of [...curves.values()].sort((a,b)=>Number(a.active)-Number(b.active))) {
      const a=boxes.get(e.source)!, b=boxes.get(e.target)!
      const x=a.right-box.left,y=a.top+a.height/2-box.top,u=b.left-box.left,v=b.top+b.height/2-box.top,m=(x+u)/2
      const p=document.createElementNS('http://www.w3.org/2000/svg','path')
      // Route claims above the middle column, through the two inter-column gutters.
      const rail=54
      const d=e.type==='claims_algo'
        ? 'M'+x+' '+y+' C'+(x+22)+' '+y+' '+(x+12)+' '+rail+' '+(x+38)+' '+rail+' H'+(u-38)+' C'+(u-12)+' '+rail+' '+(u-22)+' '+v+' '+u+' '+v
        : 'M'+x+' '+y+' C'+m+' '+y+' '+m+' '+v+' '+u+' '+v
      p.setAttribute('d',d); p.setAttribute('class',styleOf(e)+(active?' hit':' background'))
      p.dataset.source=e.source; p.dataset.target=e.target
      paths.append(p)
    }
    wires.classList.remove('inspecting'); wires.replaceChildren(paths)
  }
  // Within a dense lens, inspect one card's visible connections without changing the selection.
  function emphasize(id?:string) {
    wires.classList.toggle('inspecting',!!id)
    for (const path of wires.querySelectorAll('path')) {
      path.classList.toggle('incident',!!id && (path.dataset.source===id || path.dataset.target===id))
    }
  }
  for (const event of ['pointerover','focusin']) board.addEventListener(event,e=>{
    const card=(e.target as Element).closest<HTMLElement>('.node')
    if (card && !(e instanceof MouseEvent && card.contains(e.relatedTarget as Node))) emphasize(card.dataset.id)
  })
  for (const event of ['pointerout','focusout']) board.addEventListener(event,e=>{
    const card=(e.target as Element).closest('.node')
    if (card && !card.contains((e as FocusEvent).relatedTarget as Node)) emphasize()
  })
  new ResizeObserver(draw).observe(board)
  function detail() {
    const d=el('detail'); d.replaceChildren()
    if (lens) {
      d.append(tag('small','SQL 透镜'),tag('h2',lens.title),tag('p',lens.description))
      const seeds=lensData.get(lens)!.roots
      for (const k of kinds) {
        const ids=k==='algorithm'?seeds:lens.nodes
        d.append(tag('p',(k==='algorithm'?'命中原语':'涉及'+labels[k])+'　'+[...ids].filter(id=>byId.get(id)?.type===k).length,'stat'))
      }
      d.append(tag('h3','命中原因'))
      if (!seeds.size) d.append(tag('p','当前目录没有符合条件的节点。'))
      paginated(d,lens.seeds,12,s=>{
        const row=tag('div')
        row.append(button(byId.get(s.id)!.name,()=>select(byId.get(s.id)!),'link'),tag('p',s.reason,'note'))
        return row
      })
      const sql=tag('details'); sql.append(tag('summary','查看底层 SQL'),tag('pre',lens.sql)); d.append(sql); return
    }
    if (!selected) {
      d.append(tag('small','证据面板'),tag('h2','节点溯源'),tag('p','点击图中节点查看上下游、数学难题标签与证据。选择 SQL 透镜可查看专题命中原因。'))
      return
    }
    const n=selected
    d.append(tag('small',labels[n.type]),tag('h2',n.name),tag('code',n.id),tag('p',n.description||subtitle(n)))
    d.append(tag('p','上游节点　'+(walk([n.id],'up').nodes.size-1)+'　 /　 下游节点　'+(walk([n.id],'down').nodes.size-1),'stat'))
    for (const s of [n.math_assumption,n.risk_tags,n.quantum_status].filter(Boolean)) d.append(tag('span',s,'chip'))
    d.append(tag('h3','关联证据'))
    const records:{url:string;label:string;note?:string}[]=[]
    function evidence(url:string|undefined,label:string,note?:string) {
      if (!url || !/^https?:\/\//i.test(url)) return
      records.push({url,label,note})
    }
    evidence(n.website_url,'项目官网'); evidence(n.docs_url,'项目文档'); evidence(n.repo_url,'库仓库'); evidence(n.standard_ref,'标准参考')
    for (const url of n.repositories??[]) evidence(url,url.split('/').slice(-2).join('/'))
    for (const e of [...incoming.get(n.id)??[],...outgoing.get(n.id)??[]]) {
      const peer=byId.get(e.source===n.id?e.target:e.source)!
      evidence(e.evidence_url,relations[e.type]+' · '+peer.name,[e.manifest_path,e.dep_type,e.module_or_feature,e.usage_context,e.confidence,e.notes].filter(Boolean).join(' · '))
    }
    paginated(d,records,12,({url,label,note})=>{
      const row=tag('div'), a=tag('a',label+' ↗')
      a.href=url; a.target='_blank'; a.rel='noopener noreferrer'; a.title=url
      row.append(a); if (note) row.append(tag('p',note,'note'))
      return row
    })
    if (!records.length) d.append(tag('p','暂无可链接的证据。'))
    d.append(button('返回全图',()=>activate()))
  }
  let lastDetail:Lens|Vertex|null|undefined
  function render() {
    highlights=trace?.edges
    const roots=lens?lensData.get(lens)!.roots:new Set(selected?[selected.id]:[])
    const filters:Set<string>[]=[]
    if (category.value) filters.push(lineage(graph.projects.filter(n=>n.category===category.value).map(n=>n.id)).nodes)
    if (lang.value) filters.push(lineage(graph.crypto_libs.filter(n=>language(n)===lang.value).map(n=>n.id)).nodes)
    const rank=(n:Vertex)=>roots.has(n.id)?2:trace?.nodes.has(n.id)?1:0
    cards=new Map(); const cols=el('columns'); cols.replaceChildren()
    for (const [i,k] of kinds.entries()) {
      const nodes=all.filter(n=>n.type===k&&filters.every(set=>set.has(n.id))&&(!focused||trace?.nodes.has(n.id))).sort((a,b)=>rank(b)-rank(a))
      pages[i]=Math.min(pages[i],Math.max(0,Math.ceil(nodes.length/pageSize)-1))
      const col=tag('div','',k+' col'), head=tag('h3',labels[k]); head.append(tag('small',String(nodes.length))); col.append(head)
      for (const n of nodes.slice(pages[i]*pageSize,(pages[i]+1)*pageSize)) {
        const b=button('',()=>select(n),'node'+(trace?(trace.nodes.has(n.id)?' hit':' dim'):''))
        b.setAttribute('aria-pressed',String(roots.has(n.id))); b.title=n.name; b.dataset.id=n.id
        b.append(tag('b',n.name),tag('small',subtitle(n))); col.append(b); cards.set(n.id,b)
      }
      if (!nodes.length) col.append(tag('p','暂无节点','empty'))
      if (nodes.length>pageSize) {
        const pager=tag('div','','pager')
        const prev=button('‹',()=>{pages[i]--;render()}), next=button('›',()=>{pages[i]++;render()})
        prev.ariaLabel='上一页'+labels[k]; next.ariaLabel='下一页'+labels[k]
        prev.disabled=!pages[i]; next.disabled=(pages[i]+1)*pageSize>=nodes.length
        pager.append(prev,tag('span',(pages[i]+1)+' / '+Math.ceil(nodes.length/pageSize)),next); col.append(pager)
      }
      cols.append(col)
    }
    lensButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===0?!lens&&!selected:lens===lenses[i-1])))
    focus.disabled=!selected; focus.setAttribute('aria-pressed',String(focused)); focus.textContent=focused?'退出聚焦':'单点聚焦'
    if (lastDetail !== (lens ?? selected ?? null)) { detail(); lastDetail=lens ?? selected ?? null }
    draw()
  }
  el('status').textContent=''
  render()
}
Promise.all([read<Graph>('graph'),read<Lens[]>('lenses')]).then(([g,l])=>explore(g,l)).catch(e=>{
  el('status').textContent='无法加载图谱数据，请检查导出文件并刷新页面。 '+e.message
})
