// Detectar el idioma por la letra.

const PALABRAS = {
  eus: "eta da ez bat baina ere nire zure gure du dut dugu duzu ditu dira naiz zara gara hau hori hura ni zu gu bai ezin nahi beti orain inoiz gabe bezala gehiago oso zer nola non noiz zergatik egin izan dago daude nago zaitut maite edo ala baita beste dena guztia zuk nik ditut zen ziren zaio bizi gaur bihar atzo dela dezagun genuen zuen zaitez gaitezen nintzen zinen gaude gauza gabe",
  spa: "el la los las de que y en un una es no por con para mi tu te me se lo como pero más yo si sí todo cuando donde porque está estoy eres soy hay ya nada muy quiero sin sobre hasta nos le les del al ti ser vida amor también siempre nunca contigo cómo qué esto eso así",
  eng: "the and you i to a of in it my me is that on your for be we all love so but with this what like just know don't can oh now when are if was not do it's i'm get go baby want time never up out she he they you're can't i'll gonna wanna there",
  cat: "el la els les de que i en un una és no per amb això però més molt també què perquè seu meva teu teva sóc ets som hi ho aquest aquesta tot res encara mai sempre vull sense només cor nit jo tu nosaltres em et ens us",
  fra: "le la les de et je tu il elle nous vous que qui dans pour pas ne est suis mon ma mes ton ta tes un une des du au avec sur mais ou plus tout comme c'est j'ai moi toi rien jamais toujours amour coeur cœur",
  glg: "o a os as de que e en un unha é non por con para meu miña teu túa eu ti isto iso máis moi tamén cando onde porque nada sempre nunca vida amor quero contigo noite hai coa co xa agora moito dende sen ata xente veño teño min vai ves aquí",
  por: "o a os as de que e em um uma é não por com para meu minha teu tua eu você isso isto mais muito também quando onde porque nada sempre nunca vida amor quero coração sou estou nós tão então ainda já nem lo la ter sem",
  ita: "il lo la gli le di che e in un una è non per con mio mia tuo tua io tu questo quello più molto anche quando dove perché niente sempre mai amore cuore sono sei siamo ti mi ci",
  deu: "der die das und ich du er sie es wir ihr nicht ist bin bist ein eine mit auf für mein dein was wie wenn aber auch noch nur so liebe immer nie mich dich sich zu von im den dem",
};
const LISTAS = Object.entries(PALABRAS).map(([codigo, p]) => [codigo, new Set(p.split(' '))]);
// Una palabra que está en varias listas cuenta poco; una exclusiva de un idioma cuenta entera.
const PESO = new Map();
for (const [, lista] of LISTAS) for (const p of lista) PESO.set(p, (PESO.get(p) ?? 0) + 1);
// Terminaciones y grupos de letras típicos del euskera
const EUSKERA = /(tx|tz)|(tik|rekin|aren|etan|tzen|tzeko|rik|zko)$/;
const MIN_PALABRAS = 25;
const MIN_PROPORCION = 0.10;
const MIN_VENTAJA = 1.4;

/** Código ISO 639-2 del idioma de una letra, o null si no está claro. */
export function detectarIdioma(letra) {
  const palabras = (String(letra ?? '').replace(/\[[^\]]*\]/g, ' ').toLowerCase().match(/\p{L}+(?:'\p{L}+)?/gu) ?? [])
    .filter((p) => !(p.length >= 4 && new Set(p).size <= 2)); // «lalala», «uuuh»
  if (palabras.length < MIN_PALABRAS) return null;
  const puntos = LISTAS.map(([codigo, lista]) => {
    let n = 0;
    for (const p of palabras) {
      if (lista.has(p)) n += 1 / PESO.get(p);
      else if (codigo === 'eus' && p.length > 3 && EUSKERA.test(p)) n += 1;
    }
    return [codigo, n];
  }).sort((a, b) => b[1] - a[1]);
  const [[mejor, n1], [, n2]] = puntos;
  if (n1 / palabras.length < MIN_PROPORCION || n1 < MIN_VENTAJA * Math.max(n2, 1)) return null;
  return mejor;
}
