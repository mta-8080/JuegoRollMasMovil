import { useState, type ReactNode } from "react";
import { crewLabel } from "../lib/crew";
import { masterNote, REF_CREW, REF_ENDINGS, REF_KEYS, REF_NPCS, REF_WHERE } from "../lib/quickref";
import type { Item, PlayerOverview, Zone, ZoneItem } from "../lib/types";

type Tab = "PJ" | "PNJ" | "OBJETOS" | "CLAVES" | "FINALES";
const TABS: Tab[] = ["PJ", "PNJ", "OBJETOS", "CLAVES", "FINALES"];

/**
 * Consulta rápida del máster: tripulación, PNJ, objetos, claves y finales.
 * Se abre desde la GUÍA y no toca nada de la partida: solo lee.
 */
export default function QuickRefSheet({
  players,
  items,
  zones,
  onClose,
}: {
  players: PlayerOverview[];
  items: Item[];
  zones: Zone[];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("OBJETOS");
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-term-bg text-term-green">
      <header className="safe-top shrink-0 border-b border-term-line">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 shrink-0 items-center rounded border border-term-line px-3 text-[11px] tracking-widest text-term-dim"
          >
            ← VOLVER
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] tracking-[0.3em] text-term-dim">PARA EL MÁSTER</div>
            <div className="truncate text-base font-bold leading-tight">CONSULTA RÁPIDA</div>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto px-4 pb-2.5">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={`min-h-[36px] shrink-0 rounded border px-2.5 ${
                tab === t ? "border-term-green bg-term-green/15 text-term-green" : "border-term-line text-term-dim"
              }`}
            >
              {/* el tamaño va en el span: la regla global de los botones pisa el de la clase */}
              <span className="text-[10px] tracking-widest">{t}</span>
            </button>
          ))}
        </div>
      </header>
      <div className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 lg:mx-auto lg:w-full lg:max-w-2xl">
        {tab === "PJ" && <CrewTab players={players} items={items} />}
        {tab === "PNJ" && <NpcTab />}
        {tab === "OBJETOS" && <ObjectsTab zones={zones} items={items} players={players} />}
        {tab === "CLAVES" && <Pairs head={["Qué", "Abre o sirve para"]} rows={REF_KEYS} />}
        {tab === "FINALES" && (
          <div className="space-y-3">
            <Pairs head={["Final", "Cuándo"]} rows={REF_ENDINGS} />
            <p className="text-[12px] leading-snug text-term-green/80">
              Si salvaron a Garbanzo, se acurruca en el regazo del jugador que lee el último registro.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Una fila que se abre al pulsarla: título siempre a la vista, el detalle debajo. */
function Fold({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded border border-term-line/70">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-2 px-2.5 py-2 text-left">
        <span className="mt-[3px] w-3 shrink-0 text-[10px] text-term-dim">{open ? "▾" : "▸"}</span>
        <span className="min-w-0 flex-1 text-[13px] leading-snug">{title}</span>
        {aside && <span className="shrink-0 pt-[2px] text-right text-[9px] tracking-widest text-term-amber">{aside}</span>}
      </button>
      {open && <div className="space-y-1.5 border-t border-term-line/60 px-2.5 py-2 pl-7 text-[12px] leading-snug text-term-green/85">{children}</div>}
    </li>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p>
      <span className="text-[10px] tracking-widest text-term-dim">{label.toUpperCase()} · </span>
      {children}
    </p>
  );
}

function holdersOf(item: ZoneItem, items: Item[], players: PlayerOverview[]): string {
  return players
    .filter((p) => items.some((i) => i.playerId === p.player.id && i.name === item.name))
    .map((p) => (p.player.characterName ?? p.player.name).split(" ")[0].toUpperCase())
    .join(", ");
}

function ObjectsTab({ zones, items, players }: { zones: Zone[]; items: Item[]; players: PlayerOverview[] }) {
  const withItems = zones.filter((z) => z.items.length > 0);
  if (withItems.length === 0) return <p className="text-[12px] text-term-dim">No hay objetos en los escenarios.</p>;
  return (
    <div className="space-y-4">
      <p className="text-[11px] leading-snug text-term-dim">Pulsa un objeto para ver qué hace. Para darlo, usa ASIGNAR en la escena o en MESA.</p>
      {withItems.map((z) => (
        <section key={z.id}>
          <h2 className="mb-1.5 text-[10px] tracking-[0.3em] text-term-dim">{z.name.toUpperCase()}</h2>
          <ul className="space-y-1.5">
            {z.items.map((it) => {
              const who = holdersOf(it, items, players);
              return (
                <Fold
                  key={it.code}
                  title={
                    <>
                      <span className="text-term-dim">{it.code} · </span>
                      {it.name}
                      {it.quantity > 1 && <span className="text-term-dim"> ×{it.quantity}</span>}
                    </>
                  }
                  aside={who || undefined}
                >
                  {it.description && <p>{it.description}</p>}
                  {masterNote(it.code) && <Note>{masterNote(it.code)}</Note>}
                  {REF_WHERE[it.code] && <Line label="Dónde">{REF_WHERE[it.code]}</Line>}
                  {who && <Line label="Lo tiene">{who}</Line>}
                </Fold>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CrewTab({ players, items }: { players: PlayerOverview[]; items: Item[] }) {
  const crew = players.filter((p) => p.player.role === "PLAYER");
  if (crew.length === 0) return <p className="text-[12px] text-term-dim">Todavía no hay tripulación.</p>;
  return (
    <ul className="space-y-1.5">
      {crew.map((p) => {
        const ref = p.player.characterCode ? REF_CREW[p.player.characterCode] : undefined;
        const own = items.filter((i) => i.playerId === p.player.id);
        return (
          <Fold key={p.player.id} title={<span className="font-bold">{crewLabel(p.player)}</span>}>
            {ref && (
              <>
                <p className="text-term-green">{ref.stats}</p>
                <Line label="Mejor en">{ref.best}</Line>
                <Line label="Secreto">{ref.secret}</Line>
                <Line label="Acto 3">{ref.act3}</Line>
                <Line label="Le llegan">{ref.messages}</Line>
              </>
            )}
            <div>
              <div className="text-[10px] tracking-widest text-term-dim">LLEVA</div>
              {own.length === 0 ? (
                <p className="text-term-dim">Nada asignado.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {own.map((i) => (
                    <OwnedItem key={i.id} item={i} />
                  ))}
                </ul>
              )}
            </div>
          </Fold>
        );
      })}
    </ul>
  );
}

/** Lo que el jugador no lee en su inventario. */
function Note({ children }: { children: ReactNode }) {
  return (
    <p className="text-term-amber/90">
      <span className="text-[10px] tracking-widest">SOLO MÁSTER · </span>
      {children}
    </p>
  );
}

/** Objeto que ya lleva alguien: el nombre a la vista y la descripción al pulsar. */
function OwnedItem({ item }: { item: Item }) {
  const [open, setOpen] = useState(false);
  const note = masterNote(null, item.description);
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        disabled={!item.description}
        className="text-left disabled:cursor-default"
      >
        <span className="text-[12px] leading-snug">
          <span className="text-term-dim">{item.description ? (open ? "▾ " : "▸ ") : "· "}</span>
          {item.name}
          {item.quantity > 1 && <span className="text-term-dim"> ×{item.quantity}</span>}
        </span>
      </button>
      {open && item.description && (
        <div className="space-y-0.5 pl-3 text-[11px]">
          <p className="text-term-green/75">{item.description}</p>
          {note && <Note>{note}</Note>}
        </div>
      )}
    </li>
  );
}

function NpcTab() {
  return (
    <ul className="space-y-1.5">
      {REF_NPCS.map((n) => (
        <Fold
          key={n.name}
          title={
            <>
              <span className="font-bold">{n.name}</span>
              <span className="block text-[11px] text-term-dim">{n.sub}</span>
            </>
          }
        >
          {n.lines.map(([label, text]) => (
            <Line key={label} label={label}>
              {text}
            </Line>
          ))}
        </Fold>
      ))}
    </ul>
  );
}

function Pairs({ head, rows }: { head: [string, string]; rows: Array<[string, string]> }) {
  return (
    <div className="overflow-hidden rounded border border-term-line">
      <div className="grid grid-cols-[minmax(96px,38%)_1fr] bg-term-panel text-[10px] tracking-widest text-term-dim">
        <div className="px-2 py-1.5">{head[0].toUpperCase()}</div>
        <div className="px-2 py-1.5">{head[1].toUpperCase()}</div>
      </div>
      {rows.map(([a, b]) => (
        <div key={a} className="grid grid-cols-[minmax(96px,38%)_1fr] border-t border-term-line/70 text-[12px] leading-snug">
          <div className="px-2 py-1.5 font-bold">{a}</div>
          <div className="px-2 py-1.5 text-term-green/90">{b}</div>
        </div>
      ))}
    </div>
  );
}
