import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmacaoModal } from "@/components/ui/ConfirmacaoModal";
import { rotuloBotaoParaTipo } from "@/lib/validacaoSequencia";
import type { TipoRegistro } from "@/types/registroPonto";

interface BotaoRegistroProps {
  proximoTipo: TipoRegistro | null;
  diaNaoTrabalhado?: boolean;
  registrando: boolean;
  desabilitado?: boolean;
  /** O dia foi encerrado por saída antecipada (muda a mensagem final). */
  saidaAntecipada?: boolean;
  onRegistrar: () => void;
}

export function BotaoRegistro({ proximoTipo, diaNaoTrabalhado, registrando, desabilitado, saidaAntecipada, onRegistrar }: BotaoRegistroProps) {
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false);

  function confirmarRegistro() {
    setConfirmacaoAberta(true);
  }

  if (diaNaoTrabalhado) {
    return (
      <div className="rounded-card border border-surface-border bg-white px-6 py-8 text-center shadow-sm">
        <p className="font-display text-base font-semibold text-ink-900">Dia sem expediente</p>
        <p className="font-body text-sm text-ink-600">A jornada não prevê registros para hoje.</p>
      </div>
    );
  }

  if (!proximoTipo) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-card border border-green-600/20 bg-green-100 px-6 py-8 text-center shadow-sm">
        <CheckCircle2 className="h-8 w-8 text-green-600" />
        <p className="font-display text-base font-semibold text-green-600">
          {saidaAntecipada ? "Jornada encerrada" : "Jornada concluída"}
        </p>
        <p className="font-body text-sm text-ink-600">
          {saidaAntecipada
            ? "Sua saída antecipada foi registrada. Não é possível fazer novos registros hoje."
            : "Todos os registros de hoje foram feitos. Até amanhã!"}
        </p>
      </div>
    );
  }

  return (
    <>
      <Button
        onClick={confirmarRegistro}
        carregando={registrando}
        disabled={desabilitado}
        className="w-full border-2 border-transparent py-6 text-base"
      >
        {registrando ? "Registrando…" : rotuloBotaoParaTipo(proximoTipo)}
      </Button>
      <ConfirmacaoModal
        aberto={confirmacaoAberta}
        titulo="Confirmar batida de ponto"
        mensagem={`Deseja confirmar ${rotuloBotaoParaTipo(proximoTipo)}?`}
        onCancelar={() => setConfirmacaoAberta(false)}
        onConfirmar={() => {
          setConfirmacaoAberta(false);
          onRegistrar();
        }}
      />
    </>
  );
}
