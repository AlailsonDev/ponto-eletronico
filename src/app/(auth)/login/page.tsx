"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Clock3 } from "lucide-react";
import Image from "next/image";
import logoCGM from "@/assets/CGM.png";
import background from "@/assets/background.svg";
import logoPrefeitura from "@/assets/prefeitura-jaboatao.png";
import logoCtrlLab from "@/assets/ctrl-lab.png";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import {
  login,
  traduzirErroFirebase,
  buscarPerfilUsuario,
  solicitarRecuperacaoSenha,
  enviarEmailVerificacao,
  atualizarUsuarioAutenticado,
} from "@/services/auth.service";
import { rotaPadraoPorPerfil } from "@/components/layout/ProtectedRoute";
import { auth } from "@/lib/firebase/config";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [modoRecuperacao, setModoRecuperacao] = useState(false);
  const [mensagemRecuperacao, setMensagemRecuperacao] = useState<string | null>(null);
  const [agora, setAgora] = useState<Date | null>(null);
  const [emailNaoVerificado, setEmailNaoVerificado] = useState(false);
  const [reenviandoVerificacao, setReenviandoVerificacao] = useState(false);

  // Relógio local é só decorativo/informativo aqui — o timestamp que
  // efetivamente conta para o ponto vem sempre do serverTimestamp() do Firestore.
  useEffect(() => {
    setAgora(new Date());
    const intervalo = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(intervalo);
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErro(null);
    setEmailNaoVerificado(false);
    setCarregando(true);

    try {
      const user = await login(email, senha);
      const perfilUsuario = await buscarPerfilUsuario(user.uid);

      if (!perfilUsuario || perfilUsuario.status !== "ativo") {
        setErro("Sua conta está inativa. Procure o administrador do sistema.");
        setCarregando(false);
        return;
      }

      if (!user.emailVerified) {
        setEmailNaoVerificado(true);
        setErro(null);
        try {
          await enviarEmailVerificacao(user);
        } catch {
          setErro("Não foi possível enviar o e-mail agora. Use o botão de reenvio em alguns instantes.");
        }
        setCarregando(false);
        return;
      }

      router.push(rotaPadraoPorPerfil(perfilUsuario.perfil));
    } catch (err) {
      const codigo = (err as { code?: string })?.code ?? "";
      setErro(traduzirErroFirebase(codigo));
      setCarregando(false);
    }
  }

  async function reenviarVerificacao() {
    const user = auth.currentUser;
    if (!user) {
      setErro("Sua sessão expirou. Faça login novamente para receber o e-mail.");
      return;
    }
    setReenviandoVerificacao(true);
    setErro(null);
    try {
      await enviarEmailVerificacao(user);
      setErro("E-mail de verificação reenviado. Confira sua caixa de entrada e a pasta de spam.");
    } catch {
      setErro("Não foi possível reenviar agora. Aguarde alguns instantes e tente novamente.");
    } finally {
      setReenviandoVerificacao(false);
    }
  }

  async function verificarEmail() {
    const user = auth.currentUser;
    if (!user) return;
    setCarregando(true);
    await atualizarUsuarioAutenticado(user);
    if (user.emailVerified) {
      window.location.reload();
      return;
    }
    setCarregando(false);
    setErro("A verificação ainda não foi identificada. Clique no link recebido e tente novamente.");
  }

  async function handleRecuperacao(event: FormEvent) {
    event.preventDefault();
    setErro(null);
    setMensagemRecuperacao(null);
    setCarregando(true);

    try {
      await solicitarRecuperacaoSenha(email);
      setMensagemRecuperacao("Se este e-mail estiver cadastrado, enviamos um link de redefinição.");
    } catch {
      // Mesma mensagem em caso de erro, para não revelar se o e-mail existe.
      setMensagemRecuperacao("Se este e-mail estiver cadastrado, enviamos um link de redefinição.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="grid min-h-screen font-body md:grid-cols-2">
      {/* Painel institucional */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white md:flex">
        <Image
          src={background}
          alt=""
          fill
          aria-hidden="true"
          className="pointer-events-none object-cover opacity-90"
          priority
        />

        <div className="relative z-10 flex items-center">
          <span className="font-brand text-3xl tracking-wide">
            CtrlClock
          </span>
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-2 text-navy-950/0">
            <Clock3 className="h-8 w-8 text-white" />
          </div>
          <p
            className="font-mono text-6xl font-light tabular-nums text-white"
            aria-live="polite"
          >
            {agora
              ? agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
              : "--:--:--"}
          </p>
          <p className="mt-2 font-body text-sm text-white/60">
            {agora
              ? agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })
              : ""}
          </p>
          <p className="mt-6 max-w-sm font-body text-sm leading-relaxed text-white/50">
            Todo registro de ponto é gravado com o horário do servidor, não com o
            relógio do seu dispositivo — o que garante integridade e auditabilidade
            dos registros.
          </p>
        </div>

        <p className="relative z-10 font-body text-xs text-white/40">
          Aplicação em fase experimental e de acesso restrito aos servidores da Controladoria Geral do município do Jaboatão dos Guararapes.
        </p>
      </div>

      {/* Formulário */}
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface p-6 md:p-12">
        <div className="w-full max-w-sm">
          {/* <div className="mb-12 flex items-center justify-start gap-1 sm:gap-1">
            <Image
              src={arvoreTecnologia}
              alt=""
              aria-hidden="true"
              className="h-20 w-20 object-contain sm:h-24 sm:w-24"
              priority
            />
            <Image
              src={logoCGM}
              alt="Controladoria Geral do Município"
              className="h-auto w-44 object-contain sm:w-52"
              priority
            />
          </div> */}
          {/* Nome do sistema na versão mobile (o painel institucional fica oculto) */}
          <p className="mb-8 font-brand text-3xl tracking-wide text-navy-900 md:hidden">
            CtrlClock
          </p>
          {/* Logos lado a lado: larguras em % do formulário (com teto), para
              encolherem juntas em telas estreitas. A da árvore de tecnologia
              foi retirada por enquanto (arquivo mantido em src/assets). */}
          <div className="mb-8 flex items-center justify-between gap-[3%] sm:mb-10">
            <Image
              src={logoCGM}
              alt="Controladoria Geral do Município"
              className="h-auto w-[44%] max-w-44 object-contain"
              priority
            />
            <Image
              src={logoPrefeitura}
              alt="Prefeitura do Jaboatão dos Guararapes"
              className="h-auto w-[22%] max-w-[5.5rem] object-contain"
              priority
            />
            <Image
              src={logoCtrlLab}
              alt="CtrlLab — Inovação em Controle"
              className="h-auto w-[26%] max-w-24 object-contain"
              priority
            />
          </div>
          <h1 className="font-display text-2xl font-semibold text-ink-900">
            {modoRecuperacao ? "Recuperar senha" : "Entrar"}
          </h1>
          {/* <p className="mt-1 mb-8 font-body text-sm text-ink-600">
            {modoRecuperacao
              ? "Informe seu e-mail cadastrado para receber o link de redefinição."
              : "Use sua matrícula ou e-mail institucional."}
          </p> */}
          <p className="mt-1 mb-8 font-body text-sm text-ink-600">
            {modoRecuperacao
              ? "Informe seu e-mail cadastrado para receber o link de redefinição."
              : "Use o e-mail que você forneceu ao administrador para se cadastrar."}
          </p>

          {!modoRecuperacao ? (
            emailNaoVerificado ? (
              <div className="flex flex-col gap-4">
                <div className="rounded-card border border-amber-600/20 bg-amber-100 px-3.5 py-3 font-body text-sm text-amber-700">
                  Seu e-mail ainda não foi verificado. Acesse o link enviado para sua caixa de entrada
                  (confira também a pasta de spam) antes de entrar no sistema.
                </div>
                {erro && <div role="status" className="rounded-card border border-green-600/20 bg-green-100 px-3.5 py-2.5 font-body text-sm text-green-600">{erro}</div>}
                <Button type="button" onClick={verificarEmail} carregando={carregando} className="w-full">
                  Já verifiquei meu e-mail
                </Button>
                <Button type="button" variant="secondary" onClick={reenviarVerificacao} carregando={reenviandoVerificacao} className="w-full">
                  Reenviar e-mail de verificação
                </Button>
                <button type="button" onClick={() => setEmailNaoVerificado(false)} className="self-center font-body text-sm text-navy-700 hover:underline">
                  Voltar ao login
                </button>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <Input
                label="E-mail"
                type="email"
                name="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome.sobrenome@jaboatao.pe.gov.br"
              />

              <div className="relative">
                <Input
                  label="Senha"
                  type={mostrarSenha ? "text" : "password"}
                  name="senha"
                  autoComplete="current-password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((v) => !v)}
                  className="absolute right-3.5 top-[38px] text-ink-400 hover:text-ink-600"
                  aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                >
                  {mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {erro && (
                <div role="alert" className="rounded-card border border-red-600/20 bg-red-100 px-3.5 py-2.5 font-body text-sm text-red-600">
                  {erro}
                </div>
              )}

              <Button type="submit" carregando={carregando} className="mt-2 w-full">
                {carregando ? "Entrando…" : "Entrar"}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setModoRecuperacao(true);
                  setErro(null);
                }}
                className="mt-1 self-center font-body text-sm text-navy-700 hover:underline"
              >
                Esqueci minha senha
              </button>
            </form>
            )
          ) : (
            <form onSubmit={handleRecuperacao} className="flex flex-col gap-4" noValidate>
              <Input
                label="E-mail"
                type="email"
                name="email-recuperacao"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome.sobrenome@jaboatao.pe.gov.br"
              />

              {mensagemRecuperacao && (
                <div className="rounded-card border border-green-600/20 bg-green-100 px-3.5 py-2.5 font-body text-sm text-green-600">
                  {mensagemRecuperacao}
                </div>
              )}

              <Button type="submit" carregando={carregando} className="w-full">
                Enviar link de redefinição
              </Button>

              <button
                type="button"
                onClick={() => {
                  setModoRecuperacao(false);
                  setMensagemRecuperacao(null);
                  setErro(null);
                }}
                className="self-center font-body text-sm text-navy-700 hover:underline"
              >
                Voltar ao login
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
