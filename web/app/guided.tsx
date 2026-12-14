"use client";

import {useEffect, useRef, useState} from "react";
import {Speaking} from "./speaking";
import {Icon, Jharokha} from "./prototype-art";
import type {Activity, Item, Mode, Node, Pair, Profile, journeyPath} from "./journey";

type Translate = (english: string, hindi: string) => string;
type Stats = {xp: number; coins: number; streak: number; minutes: number; achievement: string | null};
export type Journey = ReturnType<typeof journeyPath> & {resume: {node: string; mode: Mode} | null; stats: Stats};
export type Feedback = {correct: boolean; answer: string};
const basePath = process.env.NEXT_PUBLIC_PAGES_PREVIEW === "1" ? process.env.NEXT_PUBLIC_BASE_PATH || "" : "/service";

export function nodeLabel(node: Node, local: Translate) {
  const position = node.number === 4 ? local("Checkpoint", "इकाई परीक्षा") : local(`Lesson ${node.number}`, `पाठ ${node.number}`);
  return local(`Unit ${node.unit}, ${position}`, `इकाई ${node.unit}, ${position}`);
}

export function JourneyPath({journey, index, dailyGoal, busy, open}: {
  journey: Journey; index: 0 | 1; dailyGoal: number; busy: boolean; open: (id: string, mode?: Mode) => void;
}) {
  const local: Translate = (e, h) => index ? h : e;
  const order = journey.legs.flatMap(leg => leg.units);
  const number = (unit: number) => order.indexOf(unit) + 1;
  const current = journey.current;
  const minutes = journey.stats.minutes;
  const progress = Math.min(minutes, dailyGoal);
  return <>
    <div className="journey-continue" data-current={current?.id || ""}>
      <div className="daily-goal">
        <div className="daily-goal-ring" role="progressbar" aria-label={local("Daily goal", "दैनिक लक्ष्य")}
          aria-valuemin={0} aria-valuemax={dailyGoal} aria-valuenow={progress}
          aria-valuetext={local(`${minutes} of ${dailyGoal} minutes`, `${dailyGoal} में से ${minutes} मिनट`)}>
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="16" className="goal-track"/>
            <circle cx="20" cy="20" r="16" pathLength="100" className="goal-value"
              strokeDasharray={`${100 * progress / dailyGoal} 100`} transform="rotate(-90 20 20)"/>
          </svg><Icon name={minutes >= dailyGoal ? "chk" : "goal"} size={17}/>
        </div>
        <div><strong>{local("Daily g
