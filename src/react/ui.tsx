// src/react/ui.tsx — 화면들이 같이 쓰는 얇은 부품. Astryx 를 감싸 이 앱의 버릇(폰은 시트, 넓은 화면은 창)을 한 곳에 둔다.
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { BottomSheet } from '@astryxdesign/core/BottomSheet';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Spinner } from '@astryxdesign/core/Spinner';
import { useToast } from '@astryxdesign/core/Toast';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AdminTag } from './admin';
import { useBackClose, useBackCover } from './backClose';
import { faceKind } from '../components/face';
import type { Player } from '../lib/types';

/** 미디어 쿼리. 빌드 때는 항상 false 로 그리고 화면이 뜬 뒤에 맞춘다. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore((cb) => {
    const m = window.matchMedia(query);
    m.addEventListener('change', cb);
    return () => m.removeEventListener('change', cb);
  }, () => window.matchMedia(query).matches, () => false);
}

/** 짧은 알림. 같은 자리에 하나만 뜨고 스스로 사라진다. */
export function useNotify(): { ok: (m: string) => void; error: (m: string) => void } {
  const show = useToast();
  return useMemo(() => ({
    ok: (body: string) => { show({ body, uniqueID: 'wfc', autoHideDuration: 2600 }); },
    error: (body: string) => { show({ body, type: 'error', uniqueID: 'wfc', isAutoHide: true, autoHideDuration: 5000 }); },
  }), [show]);
}

/** 폰에서는 아래에서 올라오는 시트, 넓은 화면에서는 가운데 창. locked = 저장 중처럼 닫으면 안 될 때. */
export function Sheet({ title, isOpen, onClose, children, footer, locked = false }: {
  title: string; isOpen: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode; locked?: boolean;
}) {
  const wide = useMedia('(min-width: 641px)');
  useBackClose(isOpen, onClose, locked);
  const onOpenChange = (o: boolean) => { if (!o && !locked) onClose(); };
  const body = (
    <div className="sheet">
      <div className="sheet-head"><h2>{title}</h2><Button label="닫기" variant="ghost" isDisabled={locked} onClick={onClose} /></div>
      <div className="sheet-body">{children}</div>
      {footer && <div className="sheet-foot">{footer}</div>}
    </div>
  );
  return wide
    ? <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={520} maxHeight="86dvh" padding={0} purpose="form" aria-label={title}>{isOpen && body}</Dialog>
    : <BottomSheet isOpen={isOpen} onOpenChange={onOpenChange} label={title} padding={0} height="hug" purpose="form">{body}</BottomSheet>;
}

type Ask = { title: string; description: string; action: string; danger?: boolean; run: () => Promise<void> | void };
/** 되돌리기 어려운 일 앞의 확인. [묻기, 화면에 놓을 창]을 돌려준다. */
export function useConfirm(): [(a: Ask) => void, ReactNode] {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useBackCover(open, () => { if (!busy) setOpen(false); });
  const onAction = async () => {
    if (!ask || busy) return;
    setBusy(true);
    try { await ask.run(); } finally { setBusy(false); setOpen(false); }
  };
  return [(a) => { setAsk(a); setOpen(true); }, ask && (
    <AlertDialog isOpen={open} onOpenChange={(o) => { if (!busy) setOpen(o); }} title={ask.title} description={ask.description}
      cancelLabel="취소" actionLabel={ask.action} actionVariant={ask.danger ? 'destructive' : 'primary'} isActionLoading={busy} onAction={onAction} />
  )];
}

/** 하나 고르기. 항목이 많으면 옆으로 민다. */
export function Seg<T extends string | number>({ label, value, onChange, options, fill = false }: {
  label: string; value: T; onChange: (v: T) => void; options: ReadonlyArray<{ value: T; label: string }>; fill?: boolean;
}) {
  return (
    <div className={`seg${fill ? '' : ' seg-hug'}`}>
      <SegmentedControl label={label} value={String(value)} layout={fill ? 'fill' : 'hug'}
        onChange={(v) => { const o = options.find((x) => String(x.value) === v); if (o) onChange(o.value); }}>
        {options.map((o) => <SegmentedControlItem key={String(o.value)} value={String(o.value)} label={o.label} />)}
      </SegmentedControl>
    </div>
  );
}

/** 선수 동그라미. 등번호가 들어간다. */
export function Face({ p, size = 36 }: { p: Pick<Player, 'pos' | 'jersey'>; size?: number }) {
  return <span className={`face face-${faceKind(p.pos)}`} style={{ inlineSize: size, blockSize: size, fontSize: Math.round(size * 0.4) }} aria-hidden="true">{p.jersey}</span>;
}

/** 이름이 붙은 구역 하나. */
export function Section({ title, aside, children, id, admin }: { title: string; aside?: ReactNode; children: ReactNode; id?: string; admin?: boolean }) {
  return (
    <section className={admin ? 'panel is-adm' : 'panel'} id={id}>
      <div className="panel-head"><h2>{title}</h2>{admin && <AdminTag />}{aside && <div className="panel-aside">{aside}</div>}</div>
      {children}
    </section>
  );
}

/** 불러오는 중. 실패하면 사라지고 Shell 의 안내(#load-err)만 남는다. 다시 시도해서 되면 화면이 채워진다. */
export function Loading() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const onErr = () => setFailed(true);
    window.addEventListener('wfc:error', onErr);
    return () => window.removeEventListener('wfc:error', onErr);
  }, []);
  return failed ? null : <div className="loading" role="status"><Spinner size="lg" label="불러오는 중" /></div>;
}
