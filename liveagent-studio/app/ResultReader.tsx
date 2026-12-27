"use client";
import {useRef,useState} from "react";

type Sheet={name:string; rows:string[][]};

// Read only worksheet values from the workbooks exported by LiveAgent.
// Neither macros nor formulas, links or external resources are executed.
async function readSheets(file: File):Promise<Sheet[]> {
    if(file.size>20*1024*1024)throw Error("预览支持 20 MB 以内的工作簿，大文件请使用本地 Excel 打开。");
    const {unzipSync,strFromU8}=await import("fflate");
    let bytes=0;
    const parts=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
        if(!/^xl\/(workbook|sharedStrings|worksheets\/sheet\d+)\.xml$/.test(entry.name))return false;
        bytes+=entry.originalSize;
        if(bytes>40*1024*1024)throw Error("工作簿过大，请用本机 Excel 打开。");
        return true;
    }});
    const xml=(name:string)=>{
        const raw=strFromU8(parts["xl/"+name+".xml"]);
        if(raw.includes("<!DOCTYPE"))throw Error("不支持该工作簿格式");
        return new DOMParser().parseFromString(raw,"application/xml");
    };
    const shared=parts["xl/sharedStrings.xml"]?Array.from(xml("sharedStrings").querySelectorAll("si"),el=>el.textContent||""):[];
    return Array.from(xml("workbook").querySelectorAll("sheet"),(s,index)=>{
        const rows=Array.from(xml("worksheets/sheet"+(index+1)).querySelectorAll("row"),row=>{
            const cells:string[]=[];
            row.querySelectorAll("c").forEach(c=>{
                const key=c.getAttribute("r")?.match(/^[A-Z]+/)?.[0]||"";
                const col=[...key].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1;
                const value=c.querySelector("v")?.textContent??c.querySelector("is")?.textContent??"";
                if(col>=0&&col<64)cells[col]=c.getAttribute("t")==="s"?shared[Number(value)]||"":value;
            });
            return Array.from(cells,v=>v||"");
        }).filter(row=>row.some(Boolean));
        return {name:s.getAttribute("name")||String(index+1),rows};
    }).filter(s=>s.rows.length);
}

function Traffic({sheets}:{sheets:Sheet[]}) {
    const [hover,setHover]=useState(0);
    const summary=sheets.find(s=>s.name==="结论")?.rows||[];
    const idx=summary.findIndex(r=>r[0]==="数据分钟数");
    const rows=sheets.find(s=>s.name==="分钟流量")?.rows.filter(r=>r.length>=5&&r[0]!=="视频时间"&&r[4]!==""&&Number.isFinite(Number(r[4])))||[];
    const max=Math.max(1,rows.reduce((n,r)=>Math.max(n,+r[4],+r[2]||0),0));
    const x=(i:number)=>i*600/Math.max(1,rows.length-1);
    const n=Math.min(hover,rows.length-1);
    return <>
        {idx>=0&&summary[idx+1]&&<div className="result-metrics">{summary[idx].slice(0,5).map((h,i)=><div key={h}>{h}<b>{summary[idx+1][i]||"—"}</b></div>)}</div>}
        {rows.length>1&&<figure className="traffic-chart">
            <figcaption>分钟流量（人）　{rows[n][0]}　<strong>实时在线 {rows[n][4]}</strong>　进入 {rows[n][2]}</figcaption>
            <svg viewBox="0 0 600 130" aria-label="分钟流量趋势" onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.max(0,Math.round((e.clientX-r.left)/r.width*(rows.length-1))))}}>
                {[2,4].map(k=><polyline key={k} fill="none" stroke={k===4?"#087D5A":"#98a2b3"} strokeWidth="2" points={rows.map((r,i)=>x(i)+","+(125-120*Number(r[k])/max)).join(" ")}/>)}
                <path stroke="#667085" strokeDasharray="3 3" d={"M"+x(n)+" 2v124"}/>
            </svg>
            <div className="split-info"><span>{rows[0][0]}</span><span>{rows.at(-1)?.[0]}</span></div>
        </figure>}
    </>;
}

export default function ResultReader({kind,media,notify}:{kind:string;media:string;notify:(s:string)=>void}){
    const [sheets,setSheets]=useState<Sheet[]>([]),[index,setIndex]=useState(0),[fileName,setName]=useState("");
    const [error,setError]=useState(""),[pending,setPending]=useState(false),[page,setPage]=useState(0);
    const player=useRef<HTMLVideoElement>(null);
    const sheet=sheets[index],rows=sheet?.rows||[];
    const transcript=sheet?.name==="直播逐字稿拆解";
    const label=kind==="review"?"经营复盘":kind==="director"?"脚本与分镜":"逐字稿";
    async function open(file:File){
        setPending(true);setError("");setSheets([]);setPage(0);setIndex(0);
        try{
            const data=await readSheets(file);
            const required=kind==="review"?"结论":kind==="director"?"结论与脚本":"直播逐字稿拆解";
            if(!data.some(s=>s.name===required))throw Error("请选择 LiveAgent 导出的"+label+" Excel。");
            setSheets(data);setName(file.name);
        }catch(e){setError(e instanceof Error&&/工作簿|LiveAgent/.test(e.message)?e.message:"文件读取失败，请使用 LiveAgent 导出的 .xlsx 文件。")}
        finally{setPending(false)}
    }
    const time=(s:string)=>s.match(/(?:\d+:)?\d{1,2}:\d{2}(?:\.\d+)?/)?.[0];
    const jump=(s:string)=>{const v=player.current,stamp=time(s);if(!v||!stamp)return;
        v.currentTime=stamp.split(":").reduce((n,val)=>n*60+Number(val),0);
        void v.play().catch(()=>notify("请检查视频格式或手动播放"));};
    return <section className="output-reader">
        <div className="split-info"><h3>{label}预览</h3><label className="local-read">打开本地 Excel<input aria-label={"打开"+label+"工作簿"} disabled={pending} type="file" accept=".xlsx" onChange={e=>{const file=e.target.files?.[0];if(file)void open(file);e.target.value=""}}/></label></div>
        {error&&<p className="form-error" role="alert">{error}</p>}
        {pending&&<div className="load-block"/>}
        {kind==="review"&&sheet&&<Traffic sheets={sheets}/>}
        <div className={media&&transcript?"play-along":""}>
            {media&&<video key={media} controls preload="metadata" ref={player} src={media} onError={()=>notify("浏览器不支持预览此视频，仍可提交原文件")}/>}
            {!sheet?<p>选择已导出的{label}工作簿，在浏览器本地查看，不会上传。{kind==="breakdown"&&"选好同场视频后，点击时间戳即可定位。"}</p>:
            <div className="sheet-reader">
                <div className="split-info"><b>{fileName}</b><button className="plain-link" onClick={async()=>{try{await navigator.clipboard.writeText(rows.map(r=>r.join("\t")).join("\n"));notify("已复制当前工作表")}catch{notify("浏览器未允许复制，请选择文本复制")}}}>复制工作表</button></div>
                <div className="sheet-tabs">{sheets.map((s,i)=><button key={s.name} aria-pressed={i===index} onClick={()=>{setIndex(i);setPage(0)}}>{s.name}</button>)}</div>
                <div className="result-scroll" key={index+"-"+page}><table><tbody>{rows.slice(page*60,page*60+60).map((r,i)=><tr key={i}>{r.map((value,k)=><td key={k} colSpan={r.length===1?Math.max(1,...rows.slice(0,60).map(x=>x.length)):1}>
                    {media&&k===0&&time(value)&&transcript?<button className="plain-link" onClick={()=>jump(value)}>{value}</button>:value}
                </td>)}</tr>)}</tbody></table></div>
                {rows.length>60&&<div className="split-info"><button disabled={!page} onClick={()=>setPage(page-1)}>上一页</button>{page+1} / {Math.ceil(rows.length/60)}<button disabled={(page+1)*60>=rows.length} onClick={()=>setPage(page+1)}>下一页</button></div>}
            </div>}
        </div>
    </section>;
}
