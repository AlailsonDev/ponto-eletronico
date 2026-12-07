import type { Jornada } from "@/types/jornada";
import type { RegistroPonto, ResumoJornadaDia } from "@/types/registroPonto";
import { dataHojeISO, horarioParaMinutos, timestampParaMinutosDoDia } from "@/lib/formatadores";

/**
 * Monta o resumo do dia a partir dos registros brutos + a jornada configurada
 * do funcionário. Todos os cálculos usam os timestamps do servidor
 * (já materializados nos documentos) — nunca o relógio do navegador.
 */
export function calcularResumoDia(
  data: string,
  registros: RegistroPonto[],
  jornada: Jornada | null
): ResumoJornadaDia {
  const entrada = registros.find((r) => r.tipo === "ENTRADA");
  const saidaAlmoco = registros.find((r) => r.tipo === "SAIDA_ALMOCO");
  const retornoAlmoco = registros.find((r) => r.tipo === "RETORNO_ALMOCO");
  const saida = registros.find((r) => r.tipo === "SAIDA");

  const resumo: ResumoJornadaDia = {
    data,
    entrada,
    saidaAlmoco,
    retornoAlmoco,
    saida,
    incompleta: false,
  };

  // Minutos de intervalo (só computável se os dois marcos do almoço existem)
  if (saidaAlmoco?.dataHora && retornoAlmoco?.dataHora) {
    const retornoMinutos = timestampParaMinutosDoDia(retornoAlmoco.dataHora);
    const saidaAlmocoMinutos = timestampParaMinutosDoDia(saidaAlmoco.dataHora);
    if (retornoMinutos !== undefined && saidaAlmocoMinutos !== undefined) {
      resumo.minutosIntervalo = retornoMinutos - saidaAlmocoMinutos;
    }
  }

  // Minutos trabalhados = (saída - entrada) - intervalo de almoço
  if (entrada?.dataHora && saida?.dataHora) {
    const saidaMinutos = timestampParaMinutosDoDia(saida.dataHora);
    const entradaMinutos = timestampParaMinutosDoDia(entrada.dataHora);
    if (saidaMinutos !== undefined && entradaMinutos !== undefined) {
      const bruto = saidaMinutos - entradaMinutos;
      resumo.minutosTrabalhados = Math.max(0, bruto - (resumo.minutosIntervalo ?? 0));
    }
  }

  // Saída antecipada durante o almoço (saiu para almoçar e não voltou): o
  // tempo entre a saída para o almoço e a SAIDA não é trabalho, então conta
  // só da entrada até a saída para o almoço.
  if (saida?.saidaAntecipada && entrada?.dataHora && saidaAlmoco?.dataHora && !retornoAlmoco) {
    const saidaAlmocoMinutos = timestampParaMinutosDoDia(saidaAlmoco.dataHora);
    const entradaMinutos = timestampParaMinutosDoDia(entrada.dataHora);
    if (saidaAlmocoMinutos !== undefined && entradaMinutos !== undefined) {
      resumo.minutosTrabalhados = Math.max(0, saidaAlmocoMinutos - entradaMinutos);
    }
  }

  // Sem jornada configurada, ainda mostramos os valores derivados dos
  // registros; apenas atraso e hora extra dependem da jornada.
  if (!jornada) return resumo;

  // Atraso: entrada real vs. horário previsto + tolerância
  if (entrada?.dataHora) {
    const toleranciaMinutos = Number.isFinite(jornada.toleranciaMinutos)
      ? Math.max(0, jornada.toleranciaMinutos)
      : 0;
    const entradaPrevistaMin = horarioParaMinutos(jornada.entrada) + toleranciaMinutos;
    const entradaRealMin = timestampParaMinutosDoDia(entrada.dataHora);
    if (entradaRealMin !== undefined) {
      resumo.minutosAtraso = Math.max(0, entradaRealMin - entradaPrevistaMin);
    }
  }

  // Hora extra: só faz sentido calcular com a jornada completa
  if (resumo.minutosTrabalhados !== undefined) {
    resumo.minutosHoraExtra = Math.max(
      0,
      resumo.minutosTrabalhados - jornada.cargaHorariaDiariaMinutos
    );
  }

  // Jornada incompleta: dia já passou (não é hoje) e falta algum dos 4 marcos.
  // Comparação em data local (não UTC) — a versão anterior usava
  // toISOString(), que na virada da noite em UTC-3 já aponta pro dia
  // seguinte e marcava o próprio dia de hoje como "passado" prematuramente.
  const ehDataPassada = data < dataHojeISO();
  // Dia encerrado por saída antecipada não é "incompleto": a falta dos
  // registros de almoço é justificada pelo motivo informado.
  const encerradoAntecipadamente = !!(entrada && saida?.saidaAntecipada);
  resumo.incompleta = ehDataPassada && !encerradoAntecipadamente && !(entrada && saidaAlmoco && retornoAlmoco && saida);

  return resumo;
}
