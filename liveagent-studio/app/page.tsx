"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import AssistantCarousel from "./AssistantCarousel";
import ResultReader from "./ResultReader";
type View = "home" | "scout" | "breakdown" | "review" | "director" | "tasks" | "settings";
type Agent = {
    id: View;
    code: string;
    title: string;
    en: string;
    tone: string;
    desc: string;
    meta: string;
    action: string;
    localUrl?: string;
};
type Job = {
    job_id: string;
    name: string;
    agent: string;
    status: string;
    status_text: string;
    progress: number;
    message: string;
    error?: string;
    output?: string;
    output_dir?: string;
    created_at?: string;
    finished_at?: string;
    outputs?: (string | {path?:string})[];
};
const GATEWAY = "http://127.0.0.1:8785";
const SCOUT_URL = "http://127.0.0.1:8765/";
const icons: Record<string, string> = { home: "M3 11.5 12 4l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z", scout: "M15.5 15.5 21 21M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z", video: "M15 10l4.6-3a1 1 0 0 1 1.4.83v8.34a1 1 0 0 1-1.4.83L15 14M4 6h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z", review: "M4 19V9m6 10V5m6 14v-7m5 7H2", director: "M4 19.5V4.5l12 4v7l-12 4Zm12-11 4-2v7l-4 2M8 8.5v7", edit: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", tasks: "M6 7h12M6 12h12M6 17h8M3 7h.01M3 12h.01M3 17h.01", settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.4-3.5c0-.5-.05-1-.16-1.45l2-1.55-2-3.46-2.42.98a8.5 8.5 0 0 0-2.5-1.45L14 2.5h-4l-.32 2.57a8.5 8.5 0 0 0-2.5 1.45l-2.42-.98-2 3.46 2.42.98a8.5 8.5 0 0 0 2.5 1.45L10 21.5h4l.32-2.57a8.5 8.5 0 0 0 2.5-1.45l2.42.98 2-3.46-2-1.55c.11-.46.16-.95.16-1.45Z", arrow: "M5 12h14m-5-5 5 5-5 5", upload: "M12 16V4m0 0L7 9m5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5", bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4", plus: "M12 5v14M5 12h14", close: "M6 6l12 12M18 6 6 18", play: "m9 7 8 5-8 5z", check: "m5 12 4 4L19 6", help: "M9.1 9a3 3 0 1 1 5.83 1c0 2-2.93 2-2.93 4m0 4h.01", folder: "M3 6h7l2 2h9v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" };
function Icon({ name, size = 20 }: {
    name: string;
    size?: number;
}) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>; }
const agents: Agent[] = [
    { id: "scout", code: "01", title: "主播发现", en: "Creator Scout", tone: "amber", desc: "按领域筛选主播，整理达人报告和待录制名单。", meta: "蝉妈妈 · 抖音 · 快抖", action: "管理主播" },
    { id: "breakdown", code: "02", title: "直播拆解", en: "Live Breakdown", tone: "rose", desc: "上传一场直播录屏，自动提取音频、转写话术，导出带时间戳和事件标记的 Excel 逐字稿。", meta: "视频 · 阿里云转写 · Excel", action: "上传并拆解" },
    { id: "review", code: "03", title: "经营复盘", en: "Live Review", tone: "emerald", desc: "上传同一场直播的录屏和巨量百应流量表，对照话术与观众进出变化，生成复盘报告。", meta: "直播视频 · 巨量百应 · Qwen", action: "上传并复盘" },
    { id: "director", code: "04", title: "短视频编导", en: "Video Director", tone: "amber", desc: "粘贴参考视频链接，核对逐字稿，生成原创口播脚本、分镜和拍摄建议。", meta: "参考视频 · 逐字稿 · 原创脚本", action: "开始策划" }
];
const portrait = (id: View) => id === "director" ? "/live-assistant.png" : "/assistant-" + id + ".webp";
function jobFor(id:View,jobs:Job[]){
    const key=({breakdown:"直播拆解",review:"直播复盘",director:"视频编导"} as Record<string,string>)[id];
    return jobs.find(j=>j.agent===key&&j.status==="running")??jobs.find(j=>j.agent===key);
}
const statuses:Record<string,string>={running:"正在处理",completed:"分析完成",partial:"部分完成",failed:"执行失败",cancelled:"已取消",canceled:"已取消",queued:"等待执行",confirm:"等待确认"};
function duration(j:Job) {
    if (!j.created_at || (!j.finished_at && j.status!=="running")) return "—";
    const seconds=Math.floor(((j.finished_at?Date.parse(j.finished_at):Date.now())-Date.parse(j.created_at))/1000);
    return Number.isFinite(seconds)&&seconds>=0 ? Math.floor(seconds/60)+" 分 "+seconds%60+" 秒" : "—";
}
function JobSummary({job,open}:{job:Job;open:(j:Job,action:"open-file"|"open-folder")=>void}){
    return <div className="run-summary">
        <div className="split-info"><b>{job.name}</b><span className={`status ${job.status}`}>{statuses[job.status]||job.status_text}</span></div>
        <div className="split-info"><span>{job.status_text}</span><span>{job.progress}%</span></div>
        <progress max="100" value={job.progress} aria-label="任务实际进度"/>
        <p>{job.message}</p>
        {job.error && <p className="form-error">{job.error}。请核对输入文件和连接状态，再重新提交。</p>}
        {job.output && <div className="deliver"><b>{job.output.split(/[\\/]/).pop()}</b><button className="primary" onClick={()=>open(job,"open-file")}>打开成果</button><button className="secondary" onClick={()=>open(job,"open-folder")}>所在文件夹</button></div>}
        <details><summary>查看运行详情</summary><p>编号　{job.job_id}</p><p>创建　{job.created_at?.replace("T"," ")||"未记录"}　·　用时 {duration(job)}</p>
        {job.output_dir && <p>保存位置　{job.output_dir}</p>}
        {job.outputs?.map((o,i)=><p key={i}>{typeof o==="string"?o:o.path}</p>)}</details>
    </div>
}

function useScrollReveal(view: View) {
    const main = useRef<HTMLElement>(null);
    useLayoutEffect(() => {
        const root = main.current;
        if (!root || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const selector = [
            ".team-intro, .launch-grid, .launch-slot, :scope > .surface",
            ".desk-head, .desk-config, .desk-run, .flow-step, .output-reader",
            ".review-kit, .file-requirements > div, .model-explain, .review-start",
            ".director-step, .douyin-login, .director-link-input, .director-source-list > article, .director-output",
        ].join(", ");
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                entry.target.setAttribute("data-reveal", "visible");
                observer.unobserve(entry.target);
            }
        }, { rootMargin: "0px 0px -24px 0px" });
        const observeSections = () => {
            root.querySelectorAll<HTMLElement>(selector).forEach(section => {
                if (section.dataset.reveal) return;
                section.dataset.reveal = "waiting";
                observer.observe(section);
            });
        };
        observeSections();
        // Transcript and script steps mount only after the reference links are parsed.
        const workspace = root.querySelector(".director-workspace");
        const additions = workspace && new MutationObserver(observeSections);
        if (workspace && additions) additions.observe(workspace, { childList: true, subtree: true });
        return () => {
            additions?.disconnect();
            observer.disconnect();
            root.querySelectorAll("[data-reveal]").forEach(section => section.removeAttribute("data-reveal"));
        };
    }, [view]);
    return main;
}

export default function Home() {
    const [view, setView] = useState<View>("home"), [modal, setModal] = useState<View | null>(null), [guide, setGuide] = useState<Agent | null>(null), [toast, setToast] = useState(""), [jobs, setJobs] = useState<Job[]>([]), [filter, setFilter] = useState("all"), [search, setSearch] = useState(""), [taskMenu, setTaskMenu] = useState<string | null>(null), [local, setLocal] = useState<any>(null);
    const [visited,setVisited]=useState<View[]>([]);
    const [loading,setLoading]=useState(true);
    const [jobError,setJobError]=useState(false);
    const [scoutStatus,setScoutStatus]=useState("");
    const reloadHealth=async()=>{try{const r=await fetch(GATEWAY+"/api/health",{cache:"no-store"});if(!r.ok)throw Error();setLocal(await r.json())}catch{setLocal(null)}};
    const main = useScrollReveal(view);
    const current = useMemo(() => agents.find(a => a.id === view), [view]);
    const notify = (s: string) => { setToast(s); window.setTimeout(() => setToast(""), 2600); };


    const navigate = (next:View)=>{
        if(agents.some(a=>a.id===next))setVisited(old=>old.includes(next)?old:[...old,next]);
        main.current?.querySelectorAll("video").forEach(v=>v.pause());
        setView(next);setTaskMenu(null);window.scrollTo(0,0);
    };
    useEffect(()=>{
        void reloadHealth();
        void refreshJobs(true);
        const scout=async()=>{try{
            const r=await fetch(GATEWAY+"/api/scout/api/reports/status",{cache:"no-store"});
            if(!r.ok)throw Error();
            const data=await r.json();
            setScoutStatus(data.busy?"报告生成中":data.phase==="completed"?"报告已完成":data.phase==="failed"?"报告失败":"服务已连接");
        }catch{setScoutStatus("服务未连接")}};
        void scout();const timer=window.setInterval(scout,30000);
        return ()=>window.clearInterval(timer);
    },[]);




    async function refreshJobs(silent=false) {
        try {
            const response = await fetch(GATEWAY + "/api/jobs", { cache: "no-store" });
            if (!response.ok) throw new Error();
            const result = await response.json();
            if (!Array.isArray(result.jobs)) throw new Error();
            setJobError(false);setJobs(result.jobs);setTaskMenu(null);
            if(!silent)notify("任务列表已更新");
        } catch {
            setJobError(true); if(!silent)notify("未能刷新，请检查本机服务是否已启动");
        } finally {setLoading(false)}

    }
    const activeBreakdownJobs = jobs.filter(j => j.status === "running" && !j.job_id.startsWith("demo-")).map(j => j.job_id).join(",");
    useEffect(() => { if (!local || !activeBreakdownJobs)
        return; const timer = window.setInterval(async () => { for (const id of activeBreakdownJobs.split(",")) {
        try {
            const r = await fetch(`${GATEWAY}/api/jobs/${id}`);
            if (!r.ok) {setJobError(true);continue;}
            const x = await r.json();
            setJobs(old => old.map(j => j.job_id === id ? { ...j, ...x } : j));
            setJobError(false);
        }
        catch {setJobError(true)}
    } }, 1600); return () => window.clearInterval(timer); }, [activeBreakdownJobs, local]);
    const openAgent=(agent:Agent)=>{
        if(agent.id==="breakdown"||agent.id==="review")setModal(agent.id);
        else navigate(agent.id);
    };
    const addJob=(job:Job)=>{setJobs(old=>[job,...old.filter(j=>j.job_id!==job.job_id)]);notify("已提交任务，可在任务中心跟踪进度")};








    const openJobTarget = async (job: Job, action: "open-file" | "open-folder") => { if (!job.output) {
        notify(job.error || job.message || "该任务还没有输出文件");
        return;
    } try {
        const r = await fetch(`${GATEWAY}/api/jobs/${job.job_id}/${action}`, { method: "POST" });
        const x = await r.json();
        if (!r.ok)
            throw new Error(x.error || "打开失败");
        notify(action === "open-file" ? "正在打开结果文件" : "正在打开文件所在文件夹");
    }
    catch (e: any) {
        notify(e.message || "无法打开，请确认本机工作台已启动");
    } };
    return <div className="studio-shell">
    <StudioHeader view={view} go={navigate} connected={!!local} verified={!!local?.model?.verified} start={openAgent}/>
    <main ref={main} className={view === "home" ? "studio-home" : "studio-page"}>
    {view === "home" && <Dashboard jobs={jobs} scoutStatus={scoutStatus} loading={loading} jobError={jobError} onOpen={navigate} onStart={setModal} connected={!!local}/>}
    {current && <div className="desk-tabs" role="group" aria-label="切换智能体">{agents.map((a,i)=><button key={a.id} aria-pressed={a.id===view} onClick={()=>navigate(a.id)}><Icon name={specialties[i].icon} size={18}/>{a.title}</button>)}</div>}
    {agents.filter(a=>visited.includes(a.id)).map(a=><div className="agent-screen" key={a.id} hidden={view!==a.id}>
        <AgentPage agent={a} local={local} job={jobFor(a.id,jobs)} unavailable={jobError} loading={loading}
            onStart={()=>openAgent(a)} onSettings={()=>navigate("settings")} onGuide={()=>setGuide(a)}
            onNotify={notify} onJob={addJob} open={openJobTarget} history={()=>navigate("tasks")}/>
    </div>)}
    {view === "tasks" && <TaskCenter loading={loading} unavailable={jobError} onCreate={() => setModal("breakdown")} onRefresh={()=>refreshJobs()} jobs={jobs} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} taskMenu={taskMenu} setTaskMenu={setTaskMenu} onNotify={notify} onOpenFile={job => openJobTarget(job, "open-file")} onOpenFolder={job => openJobTarget(job, "open-folder")} onDelete={async (job) => { if (!window.confirm(`确认删除任务“${job.name}”？`))
            return; setJobs(old => old.filter(x => x.job_id !== job.job_id)); if (!job.job_id.startsWith("demo-"))
            fetch(`${GATEWAY}/api/jobs/${job.job_id}`, { method: "DELETE" }).catch(() => { }); notify("任务已删除"); }}/>}
    {view === "settings" && <Settings reload={reloadHealth} local={local} onNotify={notify}/>}
  </main>
    {modal && <NewTaskModal agent={agents.find(a => a.id === modal)!} local={local} onClose={() => setModal(null)} onJob={job => { setModal(null); addJob(job); navigate("tasks"); }} onNotify={notify}/>}
    {guide && <GuideModal agent={guide} onClose={() => setGuide(null)} onStart={() => { setGuide(null); openAgent(guide); }}/>}
    {toast && <div className="toast"><span><Icon name="check" size={16}/></span>{toast}</div>}</div>;
}
function StudioHeader({ view, go, connected, verified, start }: {
    view: View;
    go: (next: View) => void;
    connected: boolean;
    verified:boolean;
    start: (agent: Agent) => void;
}) {
    const [showMenu, setMenu] = useState(false);
    const [showTasks, setTasks] = useState(false);
    const close = () => { setMenu(false); setTasks(false); };
    useEffect(() => {
        if (!showMenu && !showTasks) return;
        function dismiss(event: PointerEvent) {
            if (!(event.target as Element).closest(".studio-bar")) close();
        }
        function escape(event: KeyboardEvent) {
            if (event.key === "Escape") close();
        }
        document.addEventListener("pointerdown", dismiss);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", dismiss);
            document.removeEventListener("keydown", escape);
        };
    }, [showMenu, showTasks]);
    const visit = (id: View) => { close(); go(id); };
    return <header className="studio-bar">
        <div className="studio-rail">
            <button className="studio-brand" onClick={() => visit("home")} aria-label="LiveAgent Studio 首页">
                <span className="studio-logo" aria-hidden="true"><i/><i/><i/><i/></span>
                <span>Live<span>Agent</span></span>
            </button>
            <nav id="studio-links" className={showMenu ? "studio-links expanded" : "studio-links"} aria-label="工作台导航">
                <Nav active={view === "home"} label="工作台" go={() => visit("home")}/>
                <Nav active={view === "scout"} label="主播发现" go={() => visit("scout")}/>


                <Nav active={view === "breakdown"} label="直播拆解" go={() => visit("breakdown")}/>
                <Nav active={view === "review"} label="经营复盘" go={() => visit("review")}/>
                <Nav active={view === "director"} label="短视频编导" go={() => visit("director")}/>
                <Nav active={view === "tasks"} label="任务中心" go={() => visit("tasks")}/>
            </nav>
            <div className="studio-controls">
                <button className="model-light" onClick={()=>visit("settings")} data-ready={verified}>{verified?"模型已验证":connected?"模型未验证":"本机未连接"}</button>
                <button className="studio-gear" aria-label="设置与连接" title={connected ? "设置与连接 · 本机已连接" : "设置与连接 · 仅预览模式"} aria-pressed={view === "settings"} onClick={() => visit("settings")}><Icon name="settings" size={21}/></button>
                <button className="studio-new" aria-expanded={showTasks} onClick={() => { setMenu(false); setTasks(!showTasks); }}><Icon name="plus" size={17}/>新建任务</button>
                <button className="studio-mobile" aria-controls="studio-links" aria-expanded={showMenu} aria-label="导航菜单" onClick={() => { setTasks(false); setMenu(!showMenu); }}><Icon name={showMenu ? "close" : "tasks"}/></button>
                {showTasks && <div className="studio-picker">{agents.map((a,i) =>
                    <button key={a.id} onClick={() => { close(); start(a); }}><Icon name={specialties[i].icon} size={18}/>{a.action}</button>)}</div>}
            </div>
        </div>
    </header>;
}
function Nav({ active, label, go }: { active: boolean; label: string; go: () => void }) {
    return <button aria-current={active ? "page" : undefined} onClick={go}>{label}</button>;
}

const specialties = [
    { icon: "scout", text: "从蝉妈妈榜单筛选达人，建立候选主播库。", result: "达人分析 · 录制名单" },
    { icon: "video", text: "上传直播录屏，按时间定位每一句话术。", result: "逐字稿 · 事件拆解" },
    { icon: "review", text: "对照分钟流量，找出观众停留和离开的节点。", result: "流量分析 · 复盘报告" },
    { icon: "director", text: "从参考短视频提炼结构，编写原创口播和分镜。", result: "口播脚本 · 拍摄建议" }
];

function trackPanelGlow(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;
    const panel = event.currentTarget;
    const bounds = panel.getBoundingClientRect();
    panel.style.setProperty("--glow-x", `${event.clientX - bounds.left}px`);
    panel.style.setProperty("--glow-y", `${event.clientY - bounds.top}px`);
    panel.toggleAttribute("data-glowing", true);
}

function hidePanelGlow(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.removeAttribute("data-glowing");
}

function Dashboard({ onOpen, onStart, connected,jobs,scoutStatus,loading,jobError }: {
    jobs:Job[];scoutStatus:string;loading:boolean;jobError:boolean;
    onOpen: (v: View) => void;
    onStart: (v: View) => void;
    connected: boolean;
}) {
    const [assistantIndex, setAssistantIndex] = useState(0);
    const [hoveringCard, setHoveringCard] = useState(false);

    function leaveCard(event: ReactPointerEvent<HTMLDivElement>) {
        hidePanelGlow(event);
        if (event.pointerType !== "touch") setHoveringCard(false);
    }

    return <>
        <section className="launch-hero">
            <div className="launch-layout">
                <div className="launch-copy">
                    <h1>Live<span>Agent</span></h1>
                    <h2>专业直播电商 AI 数字助理</h2>
                    <p>从筛选主播、拆解直播话术，到复盘观众流量、创作短视频脚本，把一场直播的经验带进下一场。</p>
                    <div className="launch-actions">
                        <button className="launch-main" onClick={() => onStart("breakdown")}><Icon name="upload" size={19}/>上传直播录屏</button>
                        <button className="launch-link" onClick={() => onOpen("tasks")}>查看历史任务<Icon name="arrow" size={18}/></button>
                    </div>
                    <ul className="launch-facts">
                        {["秒级时间戳","话术与流量对照","Excel / Word 导出"].map(label => <li key={label}><Icon name="check" size={15}/>{label}</li>)}
                    </ul>
                </div>
                <AssistantCarousel agents={agents} index={assistantIndex}
                    onChange={setAssistantIndex} hoveringCard={hoveringCard}/>
            </div>
        </section>
        <section className="launch-team" aria-labelledby="team-title">
            <div className="team-intro">
                <div><h2 id="team-title">你的 <span>AI</span> 直播电商团队</h2><p>选择专业智能体，开始今天的工作。</p></div>
                <button className={connected ? "launch-status connected" : "launch-status"} onClick={() => onOpen("settings")}>
                    <i/>{connected ? "本机已连接" : "仅预览模式"}<span>设置与连接</span><Icon name="arrow" size={15}/>
                </button>
            </div>
            <div className="launch-grid"
                onPointerEnter={trackPanelGlow} onPointerMove={trackPanelGlow}
                onPointerLeave={hidePanelGlow} onPointerCancel={hidePanelGlow}>
                {agents.map((agent,i) => (
                    <div key={agent.id} className="launch-slot"
                        onPointerEnter={event => {
                            if (event.pointerType === "touch") return;
                            trackPanelGlow(event);
                            setAssistantIndex(i);
                            setHoveringCard(true);
                        }}
                        onPointerMove={trackPanelGlow}
                        onPointerLeave={leaveCard} onPointerCancel={leaveCard}>
                        <button className="launch-card" aria-label={`打开${agent.title}`}
                            aria-current={i === assistantIndex || undefined} onClick={() => onOpen(agent.id)}>
                            <span className="card-trace" aria-hidden="true" />
                            <span className="launch-card-top">
                                <b>{agent.title}</b>
                                <span className="agent-state">{agent.id==="scout"?scoutStatus||"连接中":loading?"读取中":jobError?"状态不可用":jobFor(agent.id,jobs)?.status_text||"暂无任务"}</span>
                            </span>
                            <span className="launch-desc">{specialties[i].text}</span>
                            <span className="launch-result">{specialties[i].result.split(" · ").map(t=><span key={t}>{t}</span>)}</span>
                            <span className="card-open">进入工作台<Icon name="arrow" size={16}/></span>
                        </button>
                    </div>
                ))}
            </div>
        </section>
        <a className="scout-direct" href={SCOUT_URL} target="_blank" rel="noreferrer">打开独立主播发现工作台 <Icon name="arrow" size={15}/></a>
    </>;
}


function AgentPage({ agent, job, loading, unavailable, history, open, local, onStart, onGuide, onNotify, onJob, onSettings }: {
    job?:Job;loading:boolean;unavailable:boolean;history:()=>void;
    open:(job:Job,action:"open-file"|"open-folder")=>void;
    onSettings: () => void;
    agent: Agent;
    local: any;
    onStart: () => void;
    onGuide: () => void;
    onNotify: (s: string) => void;
    onJob: (job: Job) => void;
}) {
    const steps = agent.id === "scout" ? ["设置关注领域", "从蝉妈妈更新榜单", "筛选候选主播", "加入快抖监控"] : agent.id === "breakdown" ? ["选择直播视频", "提取音频并上传 OSS", "阿里云逐句转写", "拆解话术并导出 Excel"] : agent.id === "review" ? ["上传录屏与流量表", "转写直播话术", "对照观众流量", "生成复盘报告"] : ["粘贴参考链接", "提取音轨并转写", "核对参考逐字稿", "生成脚本与分镜"];
    const [video,setVideo]=useState<File|null>(null);
    const [media,setMedia]=useState("");
    useEffect(()=>{if(!video)return;const url=URL.createObjectURL(video);setMedia(url);return()=>URL.revokeObjectURL(url)},[video]);
    const scout=agent.id==="scout";
    const avatar=<img src={portrait(agent.id)} alt="" className="desk-avatar"/>;
    return <>
        <div className="desk-head">
            <div>{avatar}<div><h1>{agent.title}</h1><p>{agent.desc}</p></div></div>
            <button className="secondary" onClick={onGuide}><Icon name="help" size={16}/>使用说明</button>
        </div>
        {scout?<ScoutWorkspace local={local} onNotify={onNotify}/>:<div className="desk-layout">
          <div className="desk-config">
            <div className="split-info">
                <h2>任务配置</h2>
                <button className="cloud-link" onClick={onSettings}><Icon name="settings" size={16}/>{local?.model?.verified&&local?.oss?.verified?"Qwen 与 OSS 已验证":"设置与验证云端连接"}<Icon name="arrow" size={15}/></button>
            </div>
            {agent.id==="director"?<DirectorWorkspace local={local} onJob={onJob} onNotify={onNotify}/>:
             <NewTaskModal agent={agent} local={local} onJob={onJob} onNotify={onNotify} onClose={()=>{}} onFile={setVideo}/>}
          </div>
          <div className="desk-run">
            <div className="split-info"><h2>{avatar}{agent.title}助理</h2><button className="plain-link" onClick={history}>任务中心 <Icon name="arrow" size={15}/></button></div>
            {loading?<div className="load-block" role="status" aria-label="读取任务"/>:unavailable?<p role="alert">无法读取任务，请检查本机网关并在任务中心刷新。</p>:job?<JobSummary job={job} open={open}/>:<div className="run-idle"><b>{video?"素材已选择，尚未提交":"等待提交任务"}</b><p>{video?video.name:"提交后可在这里查看处理阶段、进度和交付文件。"}</p></div>}
            <div className="flow-list" aria-label="处理流程">{steps.map((s,i)=><div key={s} className="flow-step"><span>0{i+1}</span>{s}</div>)}</div>
            <ResultReader kind={agent.id} media={media} notify={onNotify}/>
            {agent.id==="review"&&<details className="method"><summary>文件要求与分析范围</summary><ReviewRequirements onSettings={onSettings} local={local} onStart={onStart} onNotify={onNotify}/></details>}
          </div>
        </div>}
    </>;



}
function ReviewRequirements({ local, onStart, onNotify, onSettings }: {
    onSettings: () => void;
    local: any;
    onStart: () => void;
    onNotify: (s: string) => void;
}) { const ready = local?.model?.verified && local?.oss?.verified; return <section className="review-kit"><div className="review-kit-head"><div><p className="eyebrow">TWO FILE WORKFLOW</p><h2>只需要上传两个文件</h2></div><span className={`model-pill ${ready ? "connected" : "missing"}`}><i />{ready ? `Qwen 与 OSS 已验证` : "开始前需验证 Qwen 与 OSS"}</span></div><div className="file-requirements two"><div><span>1</span><p><b>完整直播视频<em>必需</em></b><small>MP4、MOV、MKV 或 AVI。系统会自动生成带时间戳的逐字稿，无需提前拆解。</small></p></div><div><span>2</span><p><b>巨量百应流量数据<em>必需</em></b><small>直播详情页导出的分钟级流量综合趋势 Excel，用来比较不同直播时段的进入、离开、在线、停留、互动、关注、商品曝光与点击。</small></p></div></div><div className="model-explain"><Icon name="review"/><p><b>系统如何分析？</b><br />第一步通过阿里云语音转写从视频生成逐字稿；第二步用 Qwen 比较不同时间段的话术与进入、离开、实时在线、停留、互动、关注、商品曝光和点击的同步变化；第三步按统一模板输出 Excel 和 Word。本流程不分析 GMV、成交、订单或销量。</p><button onClick={() => ready ? onNotify("Qwen 与 OSS 均已实际验证") : onSettings()}>{ready ? "连接已验证" : "去设置连接"}</button></div><button className="primary review-start" onClick={onStart}>上传视频和流量表 <Icon name="arrow" size={17}/></button></section>; }
function DirectorWorkspace({ local, onJob, onNotify }: {
    local: any;
    onJob: (job: Job) => void;
    onNotify: (s: string) => void;
}) {
    const [links, setLinks] = useState(""), [sources, setSources] = useState<any[]>([]), [failures, setFailures] = useState<any[]>([]);
    const [busy, setBusy] = useState(false), [phase, setPhase] = useState(""), [outputDir, setOutputDir] = useState("");
    const [douyinStatus, setDouyinStatus] = useState<any>(null), [loginBusy, setLoginBusy] = useState(false);
    const api = async (path: string, body: any) => { const r = await fetch(`${GATEWAY}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const x = await r.json(); if (!r.ok) throw new Error(x.error || "操作失败"); return x; };
    const refreshDouyin = async () => { try { const r = await fetch(`${GATEWAY}/api/director/douyin-login`); const x = await r.json(); if (!r.ok) throw new Error(x.error || "读取失败"); setDouyinStatus(x); return x; } catch (e: any) { setDouyinStatus({ ready: false, message: e.message }); return null; } };
    const openDouyinLogin = async () => { setLoginBusy(true); try { const x = await api("/api/director/douyin-login", {}); setDouyinStatus(x); onNotify("已打开 LiveAgent 抖音登录窗口"); } catch (e: any) { onNotify(e.message); } finally { setLoginBusy(false); } };
    useEffect(() => { if (local) refreshDouyin(); }, [local]);
    const chooseFolder = async () => { try { const r = await fetch(`${GATEWAY}/api/select-folder`, { method: "POST" }); const x = await r.json(); if (!r.ok) throw new Error(x.error || "选择失败"); if (x.path) setOutputDir(x.path); } catch (e: any) { onNotify(e.message); } };
    const parseLinks = async () => { if (!local?.model?.verified || !local?.oss?.verified) { onNotify("请先在设置与连接中实际验证 Qwen 与 OSS"); return; } const items = links.split(/\r?\n/).map(line => line.trim()).filter(Boolean); if (!items.length) { onNotify("请先粘贴至少一个短视频链接"); return; } setBusy(true); setSources([]); setFailures([]); setPhase("正在逐条获取视频音轨并生成带时间戳逐字稿；链接较多时需要几分钟"); try { const x = await api("/api/director/sources", { links: items }); setSources(x.sources || []); setFailures(x.failures || []); onNotify(x.message || "短视频逐字稿处理完成"); } catch (e: any) { onNotify(e.message); } finally { setBusy(false); setPhase(""); } };
    const editTranscript = (index: number, value: string) => setSources(old => old.map((item, i) => i === index ? { ...item, transcript: value } : item));
    const create = async () => { if (!sources.length) { onNotify("请先解析短视频链接并生成逐字稿"); return; } const brief = { product: "参考视频主题", category: "", audience: "", benefits: "", price: "", pain: "", persona: "", duration: "60秒", count: "3", prohibited: "", notes: "" }; setBusy(true); try { const job = await api("/api/director/jobs", { name: "参考视频_短视频编导方案", brief, sources, output_dir: outputDir }); onJob(job); onNotify("视频编导任务已开始，可在任务中心查看进度"); } catch (e: any) { onNotify(e.message); } finally { setBusy(false); } };
    return <section className="director-workspace" id="director-workspace">
    <div className="director-step"><b>01 · 粘贴参考短视频链接</b><p className="director-hint">每行一个链接或一条抖音分享文案，最多 10 条。</p><div className={`douyin-login ${douyinStatus?.ready ? "ready" : ""}`}><div><b>{douyinStatus?.ready ? "抖音读取状态可用" : "首次使用请刷新抖音状态"}</b><small>{douyinStatus?.message || "打开专用窗口后访问或登录抖音，LiveAgent 会使用这次会话读取视频。"}</small></div><button className="secondary" disabled={loginBusy} onClick={openDouyinLogin}>{loginBusy ? "正在打开…" : "登录抖音"}</button><button className="secondary" onClick={refreshDouyin}>刷新状态</button></div><textarea className="director-link-input" value={links} onChange={e => setLinks(e.target.value)} placeholder={'粘贴抖音分享文案或视频链接'}/><button className="primary" disabled={busy} onClick={parseLinks}>{busy ? "正在提取音轨并转写…" : "解析链接并生成逐字稿"}<Icon name="arrow" size={17}/></button>{phase && <div className="research-status"><span className="research-spinner"/><p><b>正在处理参考视频</b><small>{phase}</small></p></div>}</div>
    {(sources.length > 0 || failures.length > 0) && <div className="director-step"><b>02 · 核对参考视频逐字稿</b><p className="director-hint">只会使用成功解析的逐字稿生成新脚本。你可以直接修正识别错误，也可以排除不想参考的视频。</p>{failures.length > 0 && <div className="director-failures">{failures.map((item, i) => <p key={`${item.url}-${i}`}><b>解析失败：</b>{item.url}<small>{item.error}</small></p>)}</div>}<div className="director-source-list">{sources.map((item, i) => <article key={`${item.url}-${i}`}><div className="source-title"><span>{i + 1}</span><div><h4>{item.title || `参考视频 ${i + 1}`}</h4><p>{item.author || "作者信息未提供"} · {item.duration ? `${Math.round(Number(item.duration))} 秒` : "时长未知"}</p><a href={item.url} target="_blank" rel="noreferrer">打开原视频</a></div><button onClick={() => setSources(old => old.filter((_, x) => x !== i))}>排除</button></div><textarea value={item.transcript || ""} onChange={e => editTranscript(i, e.target.value)} /></article>)}</div></div>}
    {sources.length > 0 && <div className="director-step"><b>03 · 生成原创脚本、分镜和拍摄建议</b><div className="director-output"><input value={outputDir} onChange={e => setOutputDir(e.target.value)} placeholder="留空则保存到系统默认目录"/><button className="secondary" onClick={chooseFolder}><Icon name="folder" size={17}/>选择保存文件夹</button><button className="primary" disabled={busy} onClick={create}>{busy ? "正在创建…" : "生成视频编导方案"}<Icon name="arrow" size={17}/></button></div><small>输出 Word 和 Excel：参考逐字稿拆解、原创口播脚本、逐镜分镜、拍摄清单、合规提醒和剪辑建议。</small></div>}</section>;
}
function ScoutWorkspace({ local, onNotify }: {
    local: any;
    onNotify: (s: string) => void;
}) { const [themes, setThemes] = useState<any[]>([]), [candidates, setCandidates] = useState<any[]>([]), [selected, setSelected] = useState<number[]>([]), [description, setDescription] = useState(""), [draft, setDraft] = useState<any>(null), [themeId, setThemeId] = useState(""), [period, setPeriod] = useState("day"), [busy, setBusy] = useState(false); const [report,setReport]=useState<any>(null);
    const [query,setQuery]=useState(""),[status,setStatus]=useState(""),[selectedPerson,inspect]=useState<any>(null),[pending,setPending]=useState(false);
    const drawer=useRef<HTMLDialogElement>(null);
    useEffect(()=>{if(selectedPerson)drawer.current?.showModal()},[selectedPerson]);
    const stateName:Record<string,string>={candidate:"候选",approved:"已通过",rejected:"已排除",monitoring:"监控中",recorded:"已录制",analyzed:"已拆解"};
    const filtered=candidates.filter(c=>(!themeId||String(c.theme_id)===themeId)&&(!status||c.status===status)&&[c.anchor_name,c.douyin_id,c.category,c.theme_name].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
    const api = async (path: string, init?: RequestInit) => { const r = await fetch(`${GATEWAY}/api/scout${path}`, init); const x = await r.json(); if (!r.ok)
    throw new Error(x.error || "操作失败"); return x; }; const refresh = async () => { if (!local)
    return; try {
    setPending(true);
    const [t, c] = await Promise.all([api("/api/themes"), api(`/api/candidates${themeId ? `?theme_id=${themeId}` : ""}`)]);
    setThemes(t.themes || []);
    setCandidates(c.candidates || []);
    setSelected(old=>old.filter(id=>c.candidates?.some((row:any)=>row.id===id)));
    
}
catch (e: any) {
    onNotify(e.message);
} finally {setPending(false)} };
    useEffect(()=>{void refresh()},[local]);
    useEffect(()=>{
        if(!local)return;
        const poll=()=>api("/api/reports/status").then(setReport).catch(()=>setReport(null));
        void poll();const timer=window.setInterval(poll,5000);
        return ()=>window.clearInterval(timer);
    },[local]);
    useEffect(()=>{setSelected([])},[themeId,query,status]); const understand = async () => { if (description.trim().length < 4) {
    onNotify("请先写一句关注领域描述");
    return;
} setBusy(true); try {
    setDraft((await api("/api/themes/parse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description }) })).theme);
}
catch (e: any) {
    onNotify(e.message);
}
finally {
    setBusy(false);
} }; const save = async () => { try {
    await api("/api/themes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, description }) });
    setDraft(null);
    setDescription("");
    onNotify("关注领域已创建");
    refresh();
}
catch (e: any) {
    onNotify(e.message);
} }; const updateStatus = async (status: string) => { if (!selected.length)
    return onNotify("请先勾选主播"); await api("/api/candidates/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidate_ids: selected, status }) }); onNotify("主播状态已更新"); refresh(); }; const startRank = async () => { if (!themeId)
    return onNotify("请先创建并选择关注领域"); try {
    await api("/api/chanmama/export/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme_id: Number(themeId), period }) });
    onNotify("已开始从蝉妈妈更新榜单");
}
catch (e: any) {
    onNotify(e.message);
} }; const reports = async () => { if (!selected.length)
    return onNotify("请先勾选主播"); await api("/api/reports/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidate_ids: selected }) }); onNotify("达人拆解已开始生成"); }; const addQuick = async () => { if (!selected.length)
    return onNotify("请先勾选主播"); await api("/api/recorder/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidate_ids: selected }) }); onNotify("已加入快抖录制监控"); }; if (!local)
    return <section className="surface scout-workspace"><h2>请先启动本机工作台</h2><p>启动后这里会读取你原有的关注领域、候选主播和蝉妈妈状态。</p></section>; return <section className="scout-workspace"><div className="desk-layout"><div className="desk-config"><div className="scout-create"><div><p className="eyebrow">STEP 01 · 关注领域</p><h2>描述目标主播</h2><textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="例如：寻找中高端女装主播，粉丝30万以下，排除童装和品牌官方号"/><button className="primary" onClick={understand} disabled={busy}>{busy ? "正在理解…" : "让 Agent 理解"}</button></div>{draft && <div className="theme-draft"><b>{draft.name || "新关注领域"}</b><p>类目：{draft.platform_category || "待确认"}</p><p>人群：{draft.target_audience || "待确认"}</p><p>粉丝上限：{draft.max_followers || "不限"}</p><button className="primary" onClick={save}>确认并创建</button></div>}</div><a className="cloud-link" href={SCOUT_URL} target="_blank" rel="noreferrer">独立工作台 · 导入、导出与录制 <Icon name="arrow" size={16}/></a></div>
    <div className="desk-run"><h2>候选主播 <small>{filtered.length} 位</small></h2>
    <div className="anchor-tools"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索主播名称、抖音号、类目"/><select aria-label="筛选主播状态" value={status} onChange={e=>setStatus(e.target.value)}><option value="">全部状态</option>{Object.entries(stateName).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></div><div className="scout-toolbar"><label>关注领域<select value={themeId} onChange={e => setThemeId(e.target.value)}><option value="">{themes.length?"全部领域":"请先创建领域"}</option>{themes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>榜单周期<select value={period} onChange={e => setPeriod(e.target.value)}><option value="day">日榜</option><option value="week">周榜</option><option value="month">月榜</option></select></label><button className="secondary" onClick={startRank}>从蝉妈妈更新榜单</button><button className="secondary" onClick={refresh}>刷新候选池</button></div><div className="candidate-actions"><b>已选择 {selected.length} 位主播</b><span /><button onClick={()=>void updateStatus("rejected").catch(e=>onNotify(e.message))}>排除</button><button onClick={()=>void updateStatus("approved").catch(e=>onNotify(e.message))}>通过</button><button onClick={()=>void reports().catch(e=>onNotify(e.message))}>生成达人拆解</button><button className="primary" onClick={()=>void addQuick().catch(e=>onNotify(e.message))}>自动加入快抖</button></div>
    {report && report.phase!=="idle"&&<div className="run-summary"><b>{report.message}</b><p>已处理 {report.completed} / {report.total}</p>{report.reports?.map((r:any)=><a className="plain-link" key={r.download_url} href={new URL(r.download_url,SCOUT_URL).href}>{r.anchor_name} · 下载报告</a>)}</div>}
    {pending?<div className="load-block"/>:!filtered.length?<div className="run-idle"><b>{candidates.length?"未找到符合条件的主播":"当前没有候选主播"}</b><p>可在独立工作台导入榜单或手动添加抖音主页。</p></div>:<div className="anchor-scroll"><div className="candidate-table"><div className="candidate-head"><span /><span>主播</span><span>领域</span><span>粉丝</span><span>销售表现</span><span>推荐分</span><span>状态</span></div>{filtered.map(c => <div className="candidate-row" key={c.id}><input type="checkbox" checked={selected.includes(c.id)} onChange={e => setSelected(old => e.target.checked ? [...old, c.id] : old.filter(x => x !== c.id))}/><button className="anchor-link" onClick={()=>inspect(c)}>{c.anchor_name}<small>{c.douyin_id || ""}</small></button><span>{c.theme_name || c.category}</span><span>{c.followers ?? "—"}</span><span>{c.estimated_gmv_text || c.estimated_gmv || "—"}<small>销量 {c.sales_volume_text || c.sales_volume || "—"}</small></span><strong>{c.score==null?"—":Number(c.score).toFixed(1)}</strong><em>{stateName[c.status]||c.status}</em></div>)}</div></div>}</div></div>
    <dialog ref={drawer} className="anchor-drawer" onClose={()=>inspect(null)} onClick={e=>{if(e.target===drawer.current)drawer.current?.close()}}>
        {selectedPerson&&<article><div className="split-info"><h2>{selectedPerson.anchor_name}</h2><button aria-label="关闭详情" onClick={()=>drawer.current?.close()}><Icon name="close"/></button></div>
        {Object.entries({"抖音号":selectedPerson.douyin_id,"领域":selectedPerson.theme_name,"直播品类":selectedPerson.category,"粉丝":selectedPerson.followers,"预估 GMV":selectedPerson.estimated_gmv_text??selectedPerson.estimated_gmv,"销量":selectedPerson.sales_volume_text??selectedPerson.sales_volume,"GPM":selectedPerson.gpm,"UV 价值":selectedPerson.uv_value,"推荐分":selectedPerson.score,"匹配依据":selectedPerson.reasons?.join(" · "),"数据来源":selectedPerson.source}).map(([k,v])=><p key={k}><b>{k}</b>{v==null||v===""?"—":String(v)}</p>)}</article>}
    </dialog></section>; }
function TaskCenter({ loading,unavailable,onRefresh, onCreate, jobs, filter, setFilter, search, setSearch, taskMenu, setTaskMenu, onNotify, onOpenFile, onOpenFolder, onDelete }: {
    loading:boolean;unavailable:boolean;
    onRefresh: () => Promise<void>;
    onCreate: () => void;
    jobs: Job[];
    filter: string;
    setFilter: (s: string) => void;
    search: string;
    setSearch: (s: string) => void;
    taskMenu: string | null;
    setTaskMenu: (s: string | null) => void;
    onNotify: (s: string) => void;
    onOpenFile: (j: Job) => void;
    onOpenFolder: (j: Job) => void;
    onDelete: (j: Job) => void;
}) { const [details,detail]=useState(""); const job=jobs.find(j=>j.job_id===details); const counts = { all: jobs.length, running: jobs.filter(x => x.status === "running").length, confirm: jobs.filter(x => x.status === "confirm").length, completed: jobs.filter(x => x.status === "completed").length }; const rows = jobs.filter(j => (filter === "all" || j.status === filter) && j.name.toLowerCase().includes(search.toLowerCase())); return <><div className="page-title"><div><p className="eyebrow">TASK CENTER</p><h1>任务中心</h1><p>查看处理进度、失败原因和已生成的文件。</p></div><button className="primary" onClick={()=>void onRefresh()}>刷新状态</button></div><section className="surface jobs"><div className="filter-row"><button className={`chip ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>全部 {counts.all}</button><button className={`chip ${filter === "running" ? "active" : ""}`} onClick={() => setFilter("running")}>进行中 {counts.running}</button><button className={`chip ${filter === "confirm" ? "active" : ""}`} onClick={() => setFilter("confirm")}>等待确认 {counts.confirm}</button><button className={`chip ${filter === "completed" ? "active" : ""}`} onClick={() => setFilter("completed")}>已完成 {counts.completed}</button><button className={filter==="failed"?"chip active":"chip"} onClick={()=>setFilter("failed")}>失败 {jobs.filter(j=>j.status==="failed").length}</button><span /><label>搜索任务<input placeholder="输入任务名称" value={search} onChange={e => setSearch(e.target.value)}/></label></div>
    {loading?<div className="load-block"/>:unavailable?<div className="task-empty">无法读取任务列表，请检查网关后刷新状态。</div>:rows.length === 0 ? <div className="task-empty">
        <Icon name="tasks" size={54}/>
        <b>{jobs.length ? "没有匹配的任务" : "还没有任务"}</b>
        {jobs.length ? <button className="secondary" onClick={() => { setSearch(""); setFilter("all"); }}>清除筛选条件</button>
          : <><span>上传一段直播录屏，生成第一份逐字稿。</span><button className="secondary" onClick={onCreate}>开始直播拆解</button></>}
    </div> : <div className="task-table"><div className="task-head"><span>任务名称</span><span>Agent</span><span>进度</span><span>状态</span><span>交付成果 / 说明</span><span /></div>{rows.map((r, i) => <div className={`task-row ${r.status === "failed" ? "failed-row" : ""}`} key={r.job_id}><span><i className={`file-dot d${i % 3}`}/><button className="job-name" onClick={()=>detail(r.job_id)}><b>{r.name}</b><small>{r.created_at?.replace("T"," ")||"时间未记录"} · {duration(r)}</small></button></span><span>{r.agent}</span><span><em className="progress"><i style={{ width: `${r.progress}%` }}/></em><small>{r.progress}%</small></span><span><b className={`status ${r.status}`}>{r.status_text}</b></span><span>{r.output?<button className="plain-link" onClick={()=>onOpenFile(r)}>打开成果</button>:r.error || r.message}</span><div className="task-actions"><button aria-label="任务菜单" onClick={() => setTaskMenu(taskMenu === r.job_id ? null : r.job_id)}>•••</button>{taskMenu === r.job_id && <div className="task-menu"><button onClick={() => { detail(r.job_id); setTaskMenu(null); }}>查看详情</button>{r.output && <><button onClick={() => { onOpenFile(r); setTaskMenu(null); }}>打开文件</button><button onClick={() => { onOpenFolder(r); setTaskMenu(null); }}>打开所在文件夹</button></>}<button className="danger" onClick={() => { onDelete(r); setTaskMenu(null); }}>删除任务</button></div>}</div></div>)}</div>}</section>{job&&<div className="modal-backdrop" onMouseDown={()=>detail("")}><div className="modal job-info" role="dialog" aria-label="任务详情" onMouseDown={e=>e.stopPropagation()}><div className="split-info"><h2>{job.agent}</h2><button aria-label="关闭详情" onClick={()=>detail("")}><Icon name="close"/></button></div><JobSummary job={job} open={(j,a)=>a==="open-file"?onOpenFile(j):onOpenFolder(j)}/></div></div>}</>; }
function Settings({ reload,local, onNotify }: {
    reload:()=>Promise<void>;
    local: any;
    onNotify: (s: string) => void;
}) {
    const [form, setForm] = useState({ dashscope_api_key: "", oss_access_key_id: "", oss_access_key_secret: "", oss_endpoint: local?.oss?.endpoint || "https://oss-cn-beijing.aliyuncs.com", oss_bucket: local?.oss?.bucket || "", quick_recorder_exe: local?.recorder?.path || "" }), [busy, setBusy] = useState(false);
    const change = (k: string, v: string) => setForm(x => ({ ...x, [k]: v }));
    const save = async () => { setBusy(true); try {
        const r = await fetch(`${GATEWAY}/api/connections/configure`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
        const x = await r.json();
        if (!r.ok)
            throw new Error(x.error || "保存失败");
        onNotify("配置已保存；云配置发生变化时请继续点击实际验证");
        await reload();
    }
    catch (e: any) {
        onNotify(e.message);
    }
    finally {
        setBusy(false);
    } };
    const verify = async () => { setBusy(true); try {
        const r = await fetch(`${GATEWAY}/api/connections/verify`, { method: "POST" });
        const x = await r.json();
        if (!r.ok)
            throw new Error((x.errors || []).join("；") || "验证失败");
        onNotify("Qwen 与 OSS 均已通过实际连接验证");
        await reload();
    }
    catch (e: any) {
        onNotify(e.message);
    }
    finally {
        setBusy(false);
    } };
    const model = local?.model || {}, oss = local?.oss || {};
    return <>
    <div className="page-title"><div><p className="eyebrow">SETTINGS</p><h1>设置与连接</h1><p>“已配置”只表示本机保存了资料；只有实际请求成功后才会显示“已验证”。</p></div><button className="secondary" onClick={()=>void reload()}>刷新状态</button></div>
    <section className="surface setup-overview">
      <div><p className="eyebrow">NEW USER CHECKLIST</p><h2>第一次使用，请准备云服务配置</h2><p>不要沿用来源不明的 Bucket、OSS AccessKey 或百炼 Key。录制助手是可选功能，可在下方单独填写本机路径。</p></div>
      <div className="setup-checklist"><span><b>1</b>新的百炼 API Key</span><span><b>2</b>新的 OSS Bucket</span><span><b>3</b>新 RAM 用户的 AccessKey ID</span><span><b>4</b>与该 ID 配套的 AccessKey Secret</span></div>
      <p className="tutorial-warning">所有密钥只填写在本机页面里，不要截图、不要发到聊天中，也不要转发给其他人。</p>
    </section>
    <section className="surface connection-setup">
      <div className="surface-title"><div><p className="eyebrow">STEP 01</p><h2>连接阿里云百炼 Qwen</h2><p>Qwen 用于理解逐字稿、比较直播时段并生成深度分析。</p></div><span className={model.verified ? "verified" : "unverified"}>{model.verified ? "已实际验证" : model.configured ? "已配置，未验证" : "尚未配置"}</span></div>
      <details className="binding-tutorial"><summary>从零创建百炼 API Key（点这里展开/收起）</summary><ol><li><span>1</span><p><b>打开百炼密钥页面并登录。</b>使用准备付费和长期使用的阿里云账号，不要切换到旧账号。</p></li><li><span>2</span><p><b>确认地域为“华北2（北京）”。</b>本项目默认调用北京地域的百炼服务；地域不一致时，Key 和接口可能无法配套使用。</p></li><li><span>3</span><p><b>点击“创建 API Key”。</b>归属业务空间选择“默认业务空间”，描述可以写“LiveAgent”。权限首次配置可选择“全部”。请创建百炼按量付费的通用 Key，不要使用 Token Plan 或 Coding Plan 的专属 Key。</p></li><li><span>4</span><p><b>立即复制完整密钥。</b>新密钥通常以 <b>sk-ws</b> 开头，旧格式可能以 <b>sk-</b> 开头；完整明文通常只在创建时显示一次。</p></li><li><span>5</span><p><b>粘贴到本页的 DashScope API Key 输入框。</b>先不要点击验证，继续完成下面的 OSS 配置。</p></li></ol><div className="tutorial-links"><a href="https://bailian.console.aliyun.com/?tab=model#/api-key" target="_blank" rel="noreferrer">打开百炼 API Key 页面 ↗</a><a href="https://help.aliyun.com/zh/model-studio/get-api-key" target="_blank" rel="noreferrer">查看阿里云官方说明 ↗</a></div><p className="tutorial-warning">不要只复制页面显示的脱敏 Key；必须使用创建弹窗中显示的完整密钥。</p></details>
      <label>DashScope API Key<input type="password" value={form.dashscope_api_key} onChange={e => change("dashscope_api_key", e.target.value)} placeholder={model.configured ? "已保存；不修改可留空" : "粘贴完整的 sk-ws… 或 sk-… Key"}/><small className="field-help">这里填写百炼模型 API Key，不是阿里云 AccessKey ID，也不是 Token Plan/Coding Plan Key。</small></label>
    </section>
    <section className="surface connection-setup">
      <div className="surface-title"><div><p className="eyebrow">STEP 02</p><h2>连接阿里云 OSS</h2><p>OSS 临时存放从视频提取的音频，供云端语音转写读取。</p></div><span className={oss.verified ? "verified" : "unverified"}>{oss.verified ? "已实际验证" : oss.configured ? "已配置，未验证" : "尚未配置"}</span></div>
      <details className="binding-tutorial"><summary>从零创建新的 OSS Bucket 与 RAM 凭证（点这里展开/收起）</summary>
        <div className="tutorial-section"><h3>A. 新建一个全新的 Bucket</h3><ol><li><span>1</span><p>点击“打开 OSS Bucket 页面”，确认右上角登录的是<b>拥有这个新 Bucket 的同一个阿里云主账号</b>，然后点击“创建 Bucket”。</p></li><li><span>2</span><p>Bucket 名称必须全网唯一。建议写 <b>liveagent-audio-你的数字</b>，例如 liveagent-audio-26081801；不要再填写旧名称。</p></li><li><span>3</span><p>地域选择<b>华北2（北京）</b>；存储类型选择<b>标准存储</b>；存储冗余选择<b>本地冗余</b>；读写权限选择<b>私有</b>。</p></li><li><span>4</span><p>“阻止公共访问”保持开启。版本控制、实时日志、定时备份、HDFS 等附加功能都可以保持关闭或默认值，然后完成创建。</p></li><li><span>5</span><p>创建后进入 Bucket 的“概览”，确认公网 Endpoint 为 <b>https://oss-cn-beijing.aliyuncs.com</b>。输入框里只填 Endpoint，不要拼接 Bucket 名称。</p></li></ol></div>
        <div className="tutorial-section"><h3>B. 新建专用 RAM 用户并按最小权限授权</h3><ol><li><span>1</span><p>点击“打开 RAM 用户页面”，选择“创建用户”。登录名称建议填 <b>liveagent-oss</b>，显示名称可填“LiveAgent OSS”。这个用户只供程序调用，不需要启用控制台登录。</p></li><li><span>2</span><p>为刚创建的 Bucket 新建一条<b>自定义权限策略</b>，对象资源只覆盖该 Bucket 下的 <b>live-breakdown/*</b> 与 <b>liveagent-director/*</b> 前缀。</p></li><li><span>3</span><p>对象权限授予 <b>PutObject、GetObject、DeleteObject、ListParts、AbortMultipartUpload</b>，Bucket 本身另授予 <b>GetBucketInfo</b>；不要授予账号级 <b>AliyunOSSFullAccess</b>。</p></li><li><span>4</span><p>把这条自定义策略授权给专用 RAM 用户，然后进入<b>“认证管理”或“凭证管理”</b>创建 AccessKey。不会编写策略时，请先查看阿里云 RAM 官方文档。</p></li><li><span>5</span><p>创建成功后立即保存同一组 <b>AccessKey ID</b> 和 <b>AccessKey Secret</b>。ID 通常以 LTAI 开头，Secret 只完整显示一次；两项不能分别来自不同的 Key。</p></li></ol></div>
        <div className="tutorial-section"><h3>C. 回到本页填写四个字段</h3><ul><li><b>AccessKey ID：</b>新 RAM 用户生成的 LTAI…</li><li><b>AccessKey Secret：</b>与上面 ID 同时生成的完整 Secret</li><li><b>Endpoint：</b>北京地域填写 https://oss-cn-beijing.aliyuncs.com</li><li><b>Bucket：</b>只填写刚创建的 Bucket 名称，例如 liveagent-audio-26081801</li></ul></div>
        <div className="tutorial-links"><a href="https://oss.console.aliyun.com/bucket" target="_blank" rel="noreferrer">打开 OSS Bucket 页面 ↗</a><a href="https://ram.console.aliyun.com/users" target="_blank" rel="noreferrer">打开 RAM 用户页面 ↗</a><a href="https://help.aliyun.com/zh/ram/user-guide/grant-permissions-to-the-ram-user" target="_blank" rel="noreferrer">查看 RAM 官方授权说明 ↗</a></div><p className="tutorial-warning">如果验证提示“bucket does not belong to you”，表示 AccessKey 所属主账号与 Bucket 所属主账号不是同一个；请重新在拥有新 Bucket 的账号下创建 RAM 用户和 AccessKey。</p>
      </details>
      <div className="setup-grid"><label>AccessKey ID<input type="password" value={form.oss_access_key_id} onChange={e => change("oss_access_key_id", e.target.value)} placeholder={oss.configured ? "已保存；不修改可留空" : "粘贴新 RAM 用户的 LTAI… ID"}/><small className="field-help">必须与下面的 Secret 来自同一次创建。</small></label><label>AccessKey Secret<input type="password" value={form.oss_access_key_secret} onChange={e => change("oss_access_key_secret", e.target.value)} placeholder={oss.configured ? "已保存；不修改可留空" : "粘贴与该 ID 配套的完整 Secret"}/><small className="field-help">Secret 不会再次完整显示，丢失时请重新创建 AccessKey。</small></label><label>Endpoint<input value={form.oss_endpoint} onChange={e => change("oss_endpoint", e.target.value)} placeholder="https://oss-cn-beijing.aliyuncs.com"/><small className="field-help">不要填写 Bucket 域名，也不要在末尾添加 Bucket 名称。</small></label><label>Bucket<input value={form.oss_bucket} onChange={e => change("oss_bucket", e.target.value)} placeholder="例如 liveagent-audio-26081801"/><small className="field-help">只填新 Bucket 名称，不要填写网址。</small></label></div>
    </section>
    <section className="surface connection-setup">
      <div className="surface-title"><div><p className="eyebrow">OPTIONAL</p><h2>连接快抖直播录制助手</h2><p>只有使用主播发现中的“加入快抖录制”时才需要配置。LiveAgent Studio 不附带该第三方软件。</p></div><span className={local?.recorder?.found ? "verified" : "unverified"}>{local?.recorder?.found ? "路径有效" : local?.recorder?.configured ? "路径无效" : "可选，未配置"}</span></div>
      <label>录制助手 EXE 完整路径<input value={form.quick_recorder_exe} onChange={e => change("quick_recorder_exe", e.target.value)} placeholder="例如 C:\\Program Files\\录制助手\\录制助手.exe"/><small className="field-help">请在资源管理器中找到 EXE，按住 Shift 右键复制文件路径后粘贴到这里。可以带英文双引号，保存时会自动处理；留空表示不使用录制功能。</small></label>
    </section>
    <section className="surface final-check"><p className="eyebrow">STEP 03</p><h2>保存并实际验证</h2><ol><li>填写云服务配置；如需录制功能，再粘贴录制助手 EXE 路径。</li><li>点击“保存到本机”，系统会同时检查录制助手路径是否真实存在。</li><li>再点击“实际验证 Qwen 与 OSS”；两项都显示“已实际验证”后即可开始直播拆解和复盘。</li></ol><div className="error-guide"><b>常见报错：</b><span><strong>百炼 401</strong>：Key 不完整、已失效或误用了其他类型 Key。</span><span><strong>OSS 403 / AccessDenied</strong>：自定义策略没有覆盖当前 Bucket/前缀，或 AccessKey 与 Bucket 不属于同一主账号。</span><span><strong>录制助手路径无效</strong>：请粘贴以 .exe 结尾的完整文件路径，而不是快捷方式。</span></div></section>
    <div className="connection-actions"><button className="secondary" disabled={busy} onClick={save}>1. 保存到本机</button><button className="primary" disabled={busy} onClick={verify}>{busy ? "正在检查…" : "2. 实际验证 Qwen 与 OSS"}</button></div>
  </>;
}
function NewTaskModal({ agent, local, onClose, onJob, onNotify,onFile }: {
    onFile?:(file:File)=>void;
    agent: Agent;
    local: any;
    onClose: () => void;
    onJob: (j: Job) => void;
    onNotify: (s: string) => void;
}) { const [file, setFile] = useState<File | null>(null), [traffic, setTraffic] = useState<File | null>(null), [drag, setDrag] = useState(false), [trafficDrag, setTrafficDrag] = useState(false), [busy, setBusy] = useState(false), [name, setName] = useState(`新的${agent.title}任务`), [outputDir, setOutputDir] = useState(""), [error, setError] = useState(""); useEffect(()=>{if(file)onFile?.(file)},[file,onFile]); const chooseFolder = async () => { setError(""); try {
    const r = await fetch(`${GATEWAY}/api/select-folder`, { method: "POST" });
    const x = await r.json();
    if (!r.ok)
        throw new Error(x.error || "文件夹选择失败");
    if (x.path)
        setOutputDir(x.path);
}
catch (e: any) {
    setError(e.message || "无法打开文件夹选择器");
} }; const create = async () => { if (agent.id === "scout") {
    onClose();
    return;
} if (!file) {
    setError("请先选择直播视频");
    return;
} if (agent.id === "review" && !traffic) {
    setError("请再选择巨量百应流量 Excel");
    return;
} if (!local) {
    setError("当前打开的是在线展示页，无法访问你电脑上的处理程序。请运行桌面文件“01_启动_LiveAgent_Studio.cmd”，再在自动打开的页面上传。");
    return;
} if (!local?.model?.verified || !local?.oss?.verified) {
    setError("Qwen 或 OSS 尚未通过实际连接验证，请先到“设置与连接”完成配置和验证。");
    return;
} setBusy(true); setError(""); try {
    const fd = new FormData();
    fd.append("video", file);
    fd.append("name", name);
    if (traffic)
        fd.append("traffic", traffic);
    if (outputDir.trim())
        fd.append("output_dir", outputDir.trim());
    const url = agent.id === "review" ? "/api/review/jobs" : "/api/breakdown/jobs";
    const r = await fetch(`${GATEWAY}${url}`, { method: "POST", body: fd });
    const x = await r.json();
    if (!r.ok)
        throw new Error(x.error || "提交失败");
    onJob(x);
}
catch (e: any) {
    setError(e.message);
}
finally {
    setBusy(false);
} }; const selectTrafficFile = (candidate?: File | null) => {
    if (!candidate)
        return;
    if (!/\.(xlsx?|csv)$/i.test(candidate.name)) {
        setError("请拖入巨量百应导出的 Excel 或 CSV 文件");
        return;
    }
    setTraffic(candidate);
    setError("");
}; const drop = <label className={`drop-zone ${drag ? "drag" : ""}`} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); setFile(e.dataTransfer.files[0] || null); }}><input type="file" accept="video/*,.mkv,.avi" onChange={e => setFile(e.target.files?.[0] || null)}/><span><Icon name={file ? "check" : "upload"} size={30}/></span><b>{file ? file.name : "把直播视频拖到这里"}</b><p>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · 已选择` : "或点击选择完整直播录屏"}</p><small>支持 MP4、MOV、MKV、AVI</small></label>;
    const body=<>{drop}{agent.id === "review" && <label className={`traffic-picker ${trafficDrag ? "drag" : ""}`} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setTrafficDrag(true); }} onDragLeave={e => { e.preventDefault(); setTrafficDrag(false); }} onDrop={e => { e.preventDefault(); setTrafficDrag(false); selectTrafficFile(e.dataTransfer.files?.[0]); }}><span><Icon name={traffic ? "check" : "upload"}/></span><p><b>{traffic ? traffic.name : "把巨量百应流量 Excel 拖到这里"}</b><small>{traffic ? `${(traffic.size / 1024 / 1024).toFixed(1)} MB · 已选择` : "也可以点击选择直播详情页导出的分钟级流量表"}</small></p><input type="file" accept=".xlsx,.xls,.csv" onChange={e => selectTrafficFile(e.target.files?.[0])}/></label>}<div className="modal-field"><label>任务名称</label><input value={name} onChange={e => setName(e.target.value)}/></div>{(agent.id === "breakdown" || agent.id === "review") && <details className="path-options"><summary>高级设置 · 保存目录</summary><div className="modal-field output-folder-field"><label>{agent.id === "review" ? "复盘结果保存位置" : "拆解文件保存位置"}</label><div><input value={outputDir} onChange={e => setOutputDir(e.target.value)} placeholder="点击右侧按钮选择文件夹；留空则保存到系统默认目录"/><button type="button" className="secondary" onClick={chooseFolder}><Icon name="folder" size={17}/>选择文件夹</button></div><small>{agent.id === "review" ? "任务完成后，Excel、Word 和处理说明会一起复制到这里。" : "任务完成后，Excel 会复制到这里；任务中心仍可直接打开文件。"}</small></div></details>}{error && <div className="form-error">{error}</div>}<div className="modal-note"><span>i</span><p><b>{local?.model?.verified && local?.oss?.verified ? "Qwen 与 OSS 已验证" : "开始前需要完成连接验证"}</b><br />{agent.id === "review" ? "系统会先转写视频，再把逐字稿与流量表交给 Qwen 分析。" : "系统会从视频提取音频、上传 OSS、转写并生成拆解 Excel。"}</p></div><footer>{!onFile&&<button className="secondary" onClick={onClose}>取消</button>}<button className="primary" disabled={busy} onClick={create}>{busy ? "正在提交…" : "创建并开始"}<Icon name="arrow" size={17}/></button></footer></>;
    if(onFile)return <div className="inline-task">{body}</div>;
     return <div className="modal-backdrop" onMouseDown={onClose}><div className={`modal ${agent.id === "review" ? "review-task-modal" : ""}`} onMouseDown={e => e.stopPropagation()}><div className="modal-head"><div><p className="eyebrow">NEW TASK · {agent.code}</p><h2>开始{agent.title}</h2></div><button onClick={onClose}><Icon name="close"/></button></div>{body}</div></div>; }
function GuideModal({ agent, onClose, onStart }: {
    agent: Agent;
    onClose: () => void;
    onStart: () => void;
}) { const copy = agent.id === "scout" ? ["在当前页面描述关注领域", "确认 Agent 解析出的筛选条件", "从蝉妈妈更新榜单并筛选主播", "生成达人拆解或加入快抖录制"] : agent.id === "breakdown" ? ["在设置中填写并验证百炼与 OSS", "准备完整直播录屏，建议 MP4", "上传视频后在任务中心看实时进度", "完成后打开逐字稿拆解 Excel"] : agent.id === "review" ? ["在设置中验证 Qwen 与 OSS", "上传完整直播视频", "上传同场巨量百应分钟流量 Excel", "系统自动转写、分析并生成复盘 Excel"] : ["粘贴一个或多个由你选择的短视频链接", "Agent 提取音轨并生成带时间戳逐字稿", "核对、修正或排除参考逐字稿", "基于真实逐字稿生成原创脚本、分镜与拍摄建议"]; return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal guide-modal" onMouseDown={e => e.stopPropagation()}><div className="modal-head"><div><p className="eyebrow">HOW TO USE · {agent.code}</p><h2>{agent.title}使用说明</h2></div><button onClick={onClose}><Icon name="close"/></button></div><div className="guide-steps">{copy.map((x, i) => <div key={x}><span>{i + 1}</span><p><b>{x}</b><small>{i === 0 ? "准备与进入" : i === 3 ? "查看最终输出" : "系统会引导你完成"}</small></p></div>)}</div>{agent.id === "director" && <div className="editor-example"><b>参考素材原则：</b><p>Agent 不再自动搜索或判断“高赞”。只有你粘贴的链接会被处理；成功解析的逐字稿是后续原创脚本的唯一参考素材，失败链接会明确说明原因。</p></div>}<footer><button className="secondary" onClick={onClose}>我知道了</button><button className="primary" onClick={onStart}>现在开始 <Icon name="arrow" size={17}/></button></footer></div></div>; }
