import { Fragment, type ReactNode } from 'react';
import type { Doc, PMNode, Question, Passage, Item } from '../model/types';
import { CIRCLED } from '../model/numbering';
import { labelMap } from './labels';

type L = Map<PMNode, string>;

function Inline({ nodes, l }: { nodes?: PMNode[]; l: L }) {
  return (
    <>
      {(nodes ?? []).map((n, i) => {
        if (n.type === 'hardBreak') return <br key={i} />;
        if (n.type === 'symbolMark') return <span key={i} className="sym-t">{l.get(n) ?? '㉠'}</span>;
        if (n.type !== 'text') return null;
        let el: ReactNode = n.text;
        const marks = new Set((n.marks ?? []).map((m) => m.type));
        if (marks.has('box')) el = <span className="box">{el}</span>;
        if (marks.has('underline')) el = <u>{el}</u>;
        if (marks.has('bold')) el = <b>{el}</b>;
        return <Fragment key={i}>{el}</Fragment>;
      })}
    </>
  );
}

function Table({ n, l }: { n: PMNode; l: L }) {
  return (
    <table className={`ptbl ${n.attrs?.border === false ? 'noborder' : ''}`}>
      <tbody>
        {(n.content ?? []).map((r, i) => (
          <tr key={i}>
            {(r.content ?? []).map((c, j) => {
              const Tag = c.type === 'tableHeader' ? 'th' : 'td';
              return (
                <Tag key={j} colSpan={Number(c.attrs?.colspan) || 1} rowSpan={Number(c.attrs?.rowspan) || 1}>
                  <Blocks nodes={c.content} l={l} />
                </Tag>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Block({ n, l, indent }: { n: PMNode; l: L; indent?: boolean }) {
  if (n.type === 'paragraph') return <p className={indent ? 'pp ind' : 'pp'}><Inline nodes={n.content} l={l} />{!n.content?.length && '​'}</p>;
  if (n.type === 'table') return <Table n={n} l={l} />;
  if (n.type === 'bracketSection') {
    return (
      <div className="bs">
        {(n.content ?? []).map((c, i) => <Block key={i} n={c} l={l} indent={indent} />)}
        <span className="bs-l">{l.get(n)}</span>
      </div>
    );
  }
  return null;
}

export function Blocks({ nodes, l, indent }: { nodes?: PMNode[]; l: L; indent?: boolean }) {
  return <>{(nodes ?? []).map((n, i) => <Block key={i} n={n} l={l} indent={indent} />)}</>;
}

/** 문단 여러 개를 한 덩어리 글로(발문·선지) */
function InlineDoc({ doc, l }: { doc: Doc; l: L }) {
  return (
    <>
      {doc.content.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {p.type === 'paragraph' ? <Inline nodes={p.content} l={l} /> : null}
        </Fragment>
      ))}
    </>
  );
}

export function PassageHead({ p, range }: { p: Passage; range: string }) {
  return <p className="ph">{range && <b className="ph-r">{range}</b>}{range && ' '}{p.inst}</p>;
}

export function QuestionView({ q, num }: { q: Question; num: number }) {
  const l = labelMap(q);
  return (
    <div className="q">
      <p className="q-stem">
        <span className="q-n">{num}.</span>
        <InlineDoc doc={q.stem} l={l} />
        {q.pts > 0 && <span className="q-pts"> [{q.pts}점]</span>}
      </p>
      {q.order.map((k) => {
        const d = q[k];
        if (!d) return null;
        return k === 'bogi' ? (
          <div key={k} className="bogi">
            <span className="bogi-t">〈보 기〉</span>
            <Blocks nodes={d.content} l={l} />
          </div>
        ) : (
          <div key={k} className="q-pass"><Blocks nodes={d.content} l={l} indent /></div>
        );
      })}
      <div className="ch">
        {q.choices.map((c, i) => (
          <p key={i} className="ch-i"><span className="ch-n">{CIRCLED[i]}</span><InlineDoc doc={c} l={l} /></p>
        ))}
      </div>
    </div>
  );
}

export function itemLabels(it: Item) {
  return labelMap(it);
}
