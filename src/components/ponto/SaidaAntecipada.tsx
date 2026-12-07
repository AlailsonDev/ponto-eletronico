"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmacaoModal } from "@/components/ui/ConfirmacaoModal";
import { MOTIVO_SAIDA_ANTECIPADA_MAX, MOTIVO_SAIDA_ANTECIPADA_MIN } from "@/lib/validacaoSequencia";

interface SaidaAntecipadaProps {
  registrando: boolean;
  desabilitado?: boolean;
  onConfirmar: (motivo: string) => void;
}

/**
 * "Preciso sair mais cedo": checkbox que revela o campo de motivo e o botão
 * de confirmação. Confirmar registra a SAIDA na hora e encerra o dia — nenhum
 * outro registro é aceito depois, por isso o modal pede confirmação explícita.
 */
export function SaidaAntecipada({ registrando, desabilitado, onConfirmar }: SaidaAntecipadaProps) {
  const [marcado, setMarcado] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false);

  const motivoValido = motivo.trim().length >= MOTIVO_SAIDA_ANTECIPADA_MIN;

  return (
    <section className="rounded-card border border-surface-border bg-white p-4 shadow-sm">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={marcado}
          onChange={(event) => setMarcado(event.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-surface-border text-teal-600 focus:ring-2 focus:ring-teal-100"
        />
        <span>
          <span className="font-display text-sm font-semibold text-ink-900">Preciso sair mais cedo</span>
          <span className="mt-1 block font-body text-sm text-ink-600">
            Marque se precisar encerrar sua jornada de hoje antes do horário previsto.
          </span>
        </span>
      </label>

      {marcado && (
        <div className="mt-4 border-t border-surface-border pt-4">
          <label className="block font-body text-sm text-ink-600">
            Motivo da saída antecipada
            <textarea
              value={motivo}
              onChange={(event) => setMotivo(event.target.value)}
              maxLength={MOTIVO_SAIDA_ANTECIPADA_MAX}
              rows={3}
              placeholder="Ex.: consulta médica às 15h"
              className="mt-1 block w-full resize-y rounded-card border border-surface-border px-3 py-2 text-ink-900"
            />
          </label>
          <p className="mt-1 font-body text-xs text-ink-400">
            Ao confirmar, sua saída é registrada agora e não será possível fazer novos registros hoje.
          </p>

          <Button
            type="button"
            onClick={() => setConfirmacaoAberta(true)}
            carregando={registrando}
            disabled={desabilitado || !motivoValido}
            className="mt-4 w-full bg-red-600 hover:bg-red-600/90"
          >
            {registrando ? "Registrando…" : "Confirmar saída antecipada"}
          </Button>
        </div>
      )}

      <ConfirmacaoModal
        aberto={confirmacaoAberta}
        titulo="Confirmar saída antecipada"
        mensagem="Deseja realmente registrar sua saída agora? Sua jornada de hoje será encerrada e não será possível fazer novos registros."
        textoConfirmar="Sim, encerrar jornada"
        variante="danger"
        onCancelar={() => setConfirmacaoAberta(false)}
        onConfirmar={() => {
          setConfirmacaoAberta(false);
          onConfirmar(motivo.trim());
        }}
      />
    </section>
  );
}
