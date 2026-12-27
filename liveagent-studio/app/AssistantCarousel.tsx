"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const motionQuery = "(prefers-reduced-motion: reduce)";
const slideDelay = 3200;

function subscribeMotion(onChange: () => void) {
    const media = window.matchMedia(motionQuery);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
}

function readMotionPreference() {
    return window.matchMedia(motionQuery).matches;
}

type Assistant = { id: string; title: string };

export default function AssistantCarousel({ agents, index, onChange, hoveringCard }: {
    agents: readonly Assistant[];
    index: number;
    onChange: (index: number) => void;
    hoveringCard: boolean;
}) {
    const root = useRef<HTMLElement>(null);
    const [inView, setInView] = useState(false);
    const [paused, setPaused] = useState(false);
    const reduced = useSyncExternalStore(subscribeMotion, readMotionPreference, () => false);
    const floating = inView && !paused && !reduced;
    const playing = floating && !hoveringCard;

    useEffect(() => {
        const element = root.current;
        if (!element) return;
        let visible = true;
        const update = () => setInView(visible && !document.hidden);
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            update();
        });
        observer.observe(element);
        document.addEventListener("visibilitychange", update);
        return () => {
            observer.disconnect();
            document.removeEventListener("visibilitychange", update);
        };
    }, []);

    useEffect(() => {
        if (!playing) return;
        const timer = window.setTimeout(() => onChange((index + 1) % agents.length), slideDelay);
        return () => window.clearTimeout(timer);
    }, [playing, index, agents.length, onChange]);

    return (
        <section ref={root} className="launch-art" aria-label="四位直播助理" aria-roledescription="轮播"
            data-playing={playing} data-floating={floating}>
            <div className="launch-mascot" aria-hidden="true">
                <div className="assistant-float">
                    {agents.map((agent, i) => (
                        <picture key={agent.id} className="assistant-pose" data-active={i === index}>
                            <img src={agent.id === "director" ? "/live-assistant.png" : `/assistant-${agent.id}.webp`}
                                alt="" width="900" height="900" decoding="async" draggable={false}/>
                        </picture>
                    ))}
                </div>
            </div>
            <div className="assistant-controls">
                <div className="assistant-caption" aria-live={playing ? "off" : "polite"}>
                    {agents.map((agent, i) => (
                        <span key={agent.id} aria-hidden={i !== index}>{agent.title}</span>
                    ))}
                </div>
                {agents.map((agent, i) => (
                    <button type="button" className="assistant-dot" key={agent.id}
                        aria-label={`展示${agent.title}助理`} aria-pressed={i === index}
                        title={agent.title} onClick={() => onChange(i)}/>
                ))}
                {!reduced && (
                    <button type="button" className="assistant-toggle" aria-label={paused ? "继续轮播" : "暂停轮播"}
                        title={paused ? "继续轮播" : "暂停轮播"} onClick={() => setPaused(value => !value)}>
                        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="currentColor">
                            <path d={paused ? "M4 2l10 6-10 6z" : "M3 2h3.5v12H3zm6.5 0H13v12H9.5z"}/>
                        </svg>
                    </button>
                )}
            </div>
        </section>
    );
}
