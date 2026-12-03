/**
 * Resumen de reglas para la app. Sale de la chuleta de las hojas de personaje (jugadores) y de «Reglas en dos
 * minutos» y «El reloj de la amenaza» del guion (máster). Si cambian allí, hay que cambiarlo aquí.
 */

export type RuleBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "table"; head: [string, string]; rows: [string, string][] }
  | { kind: "panic" };

export interface RuleSection {
  title: string;
  blocks: RuleBlock[];
}

export const PANIC_TABLE: [string, string][] = [
  ["1", "Grita. Si la criatura está cerca, ya sabe dónde estáis."],
  ["2", "No puede moverse durante un asalto."],
  ["3", "Echa a correr en dirección contraria durante un asalto."],
  ["4", "Suelta lo que lleve en las manos."],
  ["5", "Ataca a lo primero que se mueva, con dado de penalización."],
  ["6", "Le queda una manía, una frase o un gesto, hasta el final del acto."],
];

const DICE_TABLE: [string, string][] = [
  ["Tirada normal", "1D100. Sale si sacas tu número o menos."],
  ["Tirada Difícil", "Igual, pero con la mitad (la columna «Difícil» de tu hoja)."],
  ["01", "Sale de maravilla, pase lo que pase."],
  ["100", "Sale fatal, pase lo que pase."],
  ["Dado de bonificación", "Tiras dos dados de decenas y te quedas con el mejor."],
  ["Dado de penalización", "Tiras dos dados de decenas y te quedas con el peor."],
  ["Gastar Suerte", "Tras fallar, restas de tu Suerte los puntos que te faltaban. Lo gastado no vuelve en esta partida."],
  ["Fuerza, aguante, reflejos", "Tirada de FUE, CON o DES con el valor tal cual."],
  ["Nervios X/Y", "Tirada contra Nervios. Si sale, pierdes X; si falla, pierdes Y."],
  ["Pánico", "Si pierdes 5 Nervios o más de una vez, el máster tira en su tabla de pánico."],
];

/** Los jugadores ven las armas que llevan; el cortador térmico (2D6) se encuentra en el sector 17. */
const DAMAGE = "Daño: puñetazo 1D3, bisturí láser 1D4 + 1, pistola 1D10, soldador 1D10.";
const DAMAGE_MASTER = "Daño: puñetazo 1D3, bisturí láser 1D4 + 1, pistola 1D10, soldador 1D10, cortador térmico 2D6.";

export const PLAYER_RULES: RuleSection[] = [
  {
    title: "CÓMO FUNCIONA",
    blocks: [
      {
        kind: "p",
        text:
          "Se juega con porcentajes, como en La llamada de Cthulhu (sistema BRP). Todo lo que tu personaje sabe hacer es un número del 1 al 100 en tu hoja: cuanto más alto, mejor se le da.",
      },
      {
        kind: "p",
        text: "No hace falta saberse nada. Cuando haga falta tirar, el máster te dice qué habilidad usar y si es normal o Difícil.",
      },
    ],
  },
  {
    title: "TU HOJA",
    blocks: [
      {
        kind: "table",
        head: ["Valor", "Qué mide"],
        rows: [
          ["FUE", "Fuerza: empujar, levantar, sujetar."],
          ["CON", "Aguante: dolor, frío, falta de aire."],
          ["TAM", "Tamaño y peso."],
          ["DES", "Reflejos y agilidad. Marca quién actúa antes en una pelea."],
          ["INT", "Inteligencia: atar cabos."],
          ["POD", "Voluntad."],
          ["EDU", "Formación y conocimientos."],
          ["PV", "Lo que aguanta tu cuerpo. A 0 caes inconsciente."],
          ["Nervios", "Lo que aguanta tu cabeza. A 0 te bloqueas hasta que acabe la escena."],
          ["Suerte", "Un colchón para cuando fallas. Se gasta y no vuelve."],
        ],
      },
    ],
  },
  {
    title: "TIRAR LOS DADOS",
    blocks: [
      { kind: "p", text: "Los dados son dos de diez: uno da las decenas y otro las unidades (00 y 0 es 100)." },
      { kind: "table", head: ["Situación", "Qué se tira"], rows: DICE_TABLE },
    ],
  },
  {
    title: "EN UNA PELEA",
    blocks: [
      {
        kind: "list",
        items: [
          "Se actúa por orden de DES, de mayor a menor.",
          "Atacar: Combatir, Armas de fuego o Armas de energía, según lo que lleves. Defenderte: Esquivar.",
          DAMAGE,
          "Si un golpe te quita la mitad de tus PV o más, es una herida grave: dado de penalización a todo lo físico hasta que te curen. A 0 PV caes inconsciente.",
        ],
      },
    ],
  },
  {
    title: "EN UNA PERSECUCIÓN",
    blocks: [
      {
        kind: "list",
        items: [
          "El camino se divide en sitios. En cada uno hay un obstáculo: se supera con una tirada (Saltar, Trepar, Esquivar…) o gastando Suerte.",
          "Fallar no te deja quieto, pero lo que te persigue se acerca.",
        ],
      },
    ],
  },
  {
    title: "CONVIENE RECORDAR",
    blocks: [
      {
        kind: "list",
        items: ["Ponerse un traje EVA cuesta un asalto."],
      },
    ],
  },
];

export const MASTER_RULES: RuleSection[] = [
  {
    title: "CÓMO PEDIR TIRADAS",
    blocks: [
      {
        kind: "list",
        items: [
          "Di qué habilidad tirar y si es normal o Difícil. A los novatos, dales el número que necesitan sacar.",
          "Una tirada fallida no esconde ninguna pista. La pista llega igual, con un coste de tiempo, de ruido o de una herida.",
          "Fuerza, aguante y reflejos son tiradas de FUE, CON o DES con el valor tal cual.",
        ],
      },
    ],
  },
  {
    title: "REGLAS EN DOS MINUTOS",
    blocks: [
      {
        kind: "list",
        items: [
          "Una tirada es 1D100 y sale si el resultado es igual o menor que la habilidad. Difícil: igual o menor que la mitad. 01 sale siempre y 100 falla siempre.",
          "Dado de bonificación: se tiran dos dados de decenas y se usa el mejor. Dado de penalización: el peor.",
          "Gastar Suerte: después de fallar, el jugador puede quitarse de la Suerte los puntos que le falten para el éxito. Lo gastado no vuelve en esta partida.",
          "Nervios X/Y: tirada contra Nervios. Si sale, pierde X puntos; si falla, pierde Y. Quien pierde 5 o más de una vez tira en la tabla de pánico. A 0 Nervios, el personaje se bloquea hasta el final de la escena.",
          "Daño: si un solo golpe quita la mitad de los PV o más, es una herida grave, con dado de penalización a todo lo físico hasta que la curen. Antes del acto 5 nadie muere: a 0 PV queda inconsciente.",
        ],
      },
    ],
  },
  { title: "TABLA DE PÁNICO (1D6)", blocks: [{ kind: "panic" }] },
  {
    title: "PELEAS Y PERSECUCIONES",
    blocks: [
      {
        kind: "list",
        items: [
          "Se actúa por orden de DES. Atacar: Combatir, Armas de fuego o Armas de energía. Defenderse: Esquivar.",
          DAMAGE_MASTER,
          "Persecución: el camino se divide en sitios con un obstáculo cada uno. Se supera con una tirada (Saltar, Trepar, Esquivar…) o gastando Suerte. Fallar no deja quieto a nadie, pero acerca a lo que persigue.",
        ],
      },
    ],
  },
  {
    title: "LA CRIATURA",
    blocks: [
      {
        kind: "list",
        items: [
          "No tiene nombre en mesa: se describe por partes y de cerca. MATRIZ la llama «organismo E-9».",
          "El fuego la hace retroceder un asalto cada vez: soldador, cortador térmico y bengalas.",
          "Sangra ácido. Herirla de cerca salpica, y un disparo fallido junto al casco puede abrir una fuga.",
          "Muere en el acto 5 (por la esclusa o los motores de la lanzadera, o con el lanzador del Pozo 9) o escapa a la tormenta.",
        ],
      },
    ],
  },
  {
    title: "EL RELOJ DE LA AMENAZA",
    blocks: [
      {
        kind: "list",
        items: [
          "Lo que un acto pasa de su duración prevista cuenta como retraso. La guía lo lleva sola.",
          "Por cada 10 minutos de retraso: +5 % de gestación para el portador y −1 minuto de oxígeno en el acto 5 (nunca menos de 10).",
          "Con 20 minutos de retraso o más, la criatura tira con dado de bonificación su primer ataque del acto 5.",
        ],
      },
    ],
  },
  {
    title: "DATOS QUE SALEN A MENUDO",
    blocks: [
      {
        kind: "list",
        items: [
          "Operar al portador: solo por debajo del 75 % de gestación (DOC-07), con el autodoc en manual y un éxito Difícil de Medicina.",
          "Traje EVA: ponérselo cuesta un asalto y lleva 15 minutos de aire.",
          "Oxígeno del acto 5: 15 minutos, +5 por cada bombona de la NEXUS-7 (OBJ-20), −1 por cada 10 minutos de retraso, sin bajar de 10.",
        ],
      },
    ],
  },
];
