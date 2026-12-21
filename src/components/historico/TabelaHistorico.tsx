import { AlertCircle, Clock } from "lucide-react";
import type { RegistroPonto, ResumoJornadaDia, SolicitacaoCorrecao, TipoRegistro } from "@/types/registroPonto";
import { formatarHorario, formatarMinutos, formatarDataBR } from "@/lib/formatadores";
import { mesclarComAusencias, RÓTULOS_CATEGORIA_AUSENCIA } from "@/lib/mesclarAusencias";
import { Badge } from "@/components/ui/Badge";

/**
 * Horário de um marco. Com solicitação pendente (correção ou inclusão), mostra
 * em amarelo o horário pedido; se já havia uma batida, ela aparece riscada
 * embaixo, porque continua valendo até a aprovação.
 */
function CelulaHorario({
  registro,
  pendente,
  temRegistro,
}: {
  registro?: RegistroPonto;
  pendente?: SolicitacaoCorrecao;
  temRegistro: boolean;
}) {
  return (
    <td className="px-4 py-3 font-mono tabular-nums text-ink-600">
      {pendente ? (
        <>
          <span
            title={`Pendente de aprovação: ${pendente.motivo}`}
            className="inline-block rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-600"
          >
            {pendente.novoHorario}
            <span className="sr-only"> (pendente de aprovação)</span>
          </span>
          {registro && (
            <span className="mt-0.5 block px-1.5 text-xs text-ink-400">
              <span className="sr-only">Horário atual: </span>
              <s>{formatarHorario(registro.dataHora)}</s>
            </span>
          )}
        </>
      ) : temRegistro ? (
        formatarHorario(registro?.dataHora)
      ) : (
        "—"
      )}
    </td>
  );
}

export function TabelaHistorico({
  dias,
  ausencias = [],
  pendentes = [],
}: {
  dias: ResumoJornadaDia[];
  ausencias?: SolicitacaoCorrecao[];
  /** Correções, inclusões de horário e justificativas de falta ainda não decididas, da mais recente para a mais antiga. */
  pendentes?: SolicitacaoCorrecao[];
}) {
  const pendentesPorDia = new Map<string, Map<TipoRegistro, SolicitacaoCorrecao>>();
  const ausenciasPendentes = new Map<string, SolicitacaoCorrecao>();
  for (const item of pendentes) {
    if (item.categoria) {
      if (!ausenciasPendentes.has(item.data)) ausenciasPendentes.set(item.data, item);
      continue;
    }
    if (!item.tipo || !item.novoHorario) continue;
    const doDia = pendentesPorDia.get(item.data) ?? new Map<TipoRegistro, SolicitacaoCorrecao>();
    // Havendo mais de um pedido para o mesmo marco, vale o mais recente.
    if (!doDia.has(item.tipo)) doDia.set(item.tipo, item);
    pendentesPorDia.set(item.data, doDia);
  }

  // Inclusão ou justificativa pedida para um dia sem linha própria (ex.: fim de semana).
  const datasExistentes = new Set(dias.map((dia) => dia.data));
  const diasSoPendentes: ResumoJornadaDia[] = Array.from(new Set([...Array.from(pendentesPorDia.keys()), ...Array.from(ausenciasPendentes.keys())]))
    .filter((data) => !datasExistentes.has(data))
    .map((data) => ({ data, incompleta: false }));

  const diasComAusencia = mesclarComAusencias([...dias, ...diasSoPendentes], ausencias).sort((a, b) => b.data.localeCompare(a.data));

  if (diasComAusencia.length === 0) {
    return (
      <div className="rounded-card border border-surface-border bg-white p-10 text-center">
        <Clock className="mx-auto mb-3 h-8 w-8 text-ink-400" />
        <p className="font-body text-sm text-ink-600">
          Nenhum registro de ponto neste período.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-surface-border bg-white">
      <table className="w-full min-w-[640px] border-collapse font-body text-sm">
        <thead>
          <tr className="border-b border-surface-border text-left text-xs font-semibold uppercase tracking-wide text-ink-400">
            <th className="px-4 py-3">Data</th>
            <th className="px-4 py-3">Entrada</th>
            <th className="px-4 py-3">Almoço</th>
            <th className="px-4 py-3">Retorno</th>
            <th className="px-4 py-3">Saída</th>
            <th className="px-4 py-3">Total</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {diasComAusencia.map((dia) => {
            const temRegistro = !!(dia.entrada || dia.saidaAlmoco || dia.retornoAlmoco || dia.saida);
            const pendentesDoDia = pendentesPorDia.get(dia.data);
            const ausenciaPendente = ausenciasPendentes.get(dia.data);
            return (
              <tr key={dia.data} className="border-b border-surface-border last:border-0">
                <td className="px-4 py-3 font-medium text-ink-900">{formatarDataBR(dia.data)}</td>
                <CelulaHorario registro={dia.entrada} pendente={pendentesDoDia?.get("ENTRADA")} temRegistro={temRegistro} />
                <CelulaHorario registro={dia.saidaAlmoco} pendente={pendentesDoDia?.get("SAIDA_ALMOCO")} temRegistro={temRegistro} />
                <CelulaHorario registro={dia.retornoAlmoco} pendente={pendentesDoDia?.get("RETORNO_ALMOCO")} temRegistro={temRegistro} />
                <CelulaHorario registro={dia.saida} pendente={pendentesDoDia?.get("SAIDA")} temRegistro={temRegistro} />
                <td className="px-4 py-3 font-mono tabular-nums text-navy-800">
                  {temRegistro ? formatarMinutos(dia.minutosTrabalhados) : "—"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-start gap-1.5">
                    {dia.ausencia ? (
                      <Badge cor="neutral">{RÓTULOS_CATEGORIA_AUSENCIA[dia.ausencia.categoria]}</Badge>
                    ) : (
                      dia.incompleta && (
                        <Badge cor="red">
                          <AlertCircle className="mr-1 h-3 w-3" />
                          Incompleto
                        </Badge>
                      )
                    )}
                    {ausenciaPendente?.categoria && (
                      <Badge cor="amber">{RÓTULOS_CATEGORIA_AUSENCIA[ausenciaPendente.categoria]}</Badge>
                    )}
                    {(pendentesDoDia || ausenciaPendente) && <Badge cor="amber">Aguardando aprovação</Badge>}
                    {dia.saida?.saidaAntecipada && (
                      <Badge cor="amber">Saída antecipada</Badge>
                    )}
                    {!!dia.minutosAtraso && dia.minutosAtraso > 0 && (
                      <Badge cor="amber">Atraso {formatarMinutos(dia.minutosAtraso)}</Badge>
                    )}
                    {!!dia.minutosHoraExtra && dia.minutosHoraExtra > 0 && (
                      <Badge cor="green">Extra {formatarMinutos(dia.minutosHoraExtra)}</Badge>
                    )}
                    {!dia.ausencia && temRegistro && !dia.incompleta && !dia.minutosAtraso && !dia.minutosHoraExtra && !dia.saida?.saidaAntecipada && !pendentesDoDia && !ausenciaPendente && (
                      <Badge cor="neutral">Normal</Badge>
                    )}
                    {dia.ausencia && (
                      <span className="block w-full font-body text-xs text-ink-500">{dia.ausencia.motivo}</span>
                    )}
                    {ausenciaPendente && (
                      <span className="block w-full font-body text-xs">
                        <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-600">
                          {ausenciaPendente.motivo}
                        </span>
                      </span>
                    )}
                    {dia.saida?.motivoSaidaAntecipada && (
                      <span className="block w-full font-body text-xs text-ink-500">{dia.saida.motivoSaidaAntecipada}</span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
