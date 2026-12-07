import { NextRequest, NextResponse, userAgent } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb, verificarTokenAtivo } from "@/lib/firebase/admin";
import { coordenadasValidas, dispositivoMovel, distanciaEmMetros, localTrabalhoDoUsuario, PRECISAO_MAXIMA_METROS } from "@/lib/geolocalizacao";
import { idRegistroPonto, MOTIVO_SAIDA_ANTECIPADA_MAX, MOTIVO_SAIDA_ANTECIPADA_MIN, TIPO_ANTERIOR } from "@/lib/validacaoSequencia";
import type { TipoRegistro } from "@/types/registroPonto";

const TIPOS: TipoRegistro[] = ["ENTRADA", "SAIDA_ALMOCO", "RETORNO_ALMOCO", "SAIDA"];

interface RegistroInput {
  data?: string;
  tipo?: TipoRegistro;
  latitude?: number;
  longitude?: number;
  precisaoMetros?: number;
  saidaAntecipada?: boolean;
  motivoSaidaAntecipada?: string;
}

function dataLocalHoje(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
}

export async function POST(request: NextRequest) {
  try {
    const header = request.headers.get("authorization");
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });

    const { uid, usuario } = await verificarTokenAtivo(token);
    const tipoDispositivo = userAgent(request).device.type;
    const userAgentHeader = request.headers.get("user-agent") ?? "";
    const localizacaoObrigatoria = tipoDispositivo === "mobile" || tipoDispositivo === "tablet" ||
      (!tipoDispositivo && dispositivoMovel(userAgentHeader));
    const body = (await request.json()) as RegistroInput;
    if (!body.data || body.data !== dataLocalHoje() || !body.tipo || !TIPOS.includes(body.tipo)) {
      return NextResponse.json({ erro: "Dados do registro inválidos.", codigo: "DADOS_INVALIDOS" }, { status: 400 });
    }
    // Saída antecipada: SAIDA que pode pular os registros de almoço, desde
    // que haja ENTRADA e um motivo.
    const saidaAntecipada = body.saidaAntecipada === true;
    const motivoSaidaAntecipada = typeof body.motivoSaidaAntecipada === "string" ? body.motivoSaidaAntecipada.trim() : "";
    if (saidaAntecipada && (body.tipo !== "SAIDA" || motivoSaidaAntecipada.length < MOTIVO_SAIDA_ANTECIPADA_MIN || motivoSaidaAntecipada.length > MOTIVO_SAIDA_ANTECIPADA_MAX)) {
      return NextResponse.json({ erro: `Informe o motivo da saída antecipada (entre ${MOTIVO_SAIDA_ANTECIPADA_MIN} e ${MOTIVO_SAIDA_ANTECIPADA_MAX} caracteres).`, codigo: "MOTIVO_INVALIDO" }, { status: 400 });
    }
    const informouLatitude = body.latitude !== undefined;
    const informouLongitude = body.longitude !== undefined;
    const informouPrecisao = body.precisaoMetros !== undefined;
    const informouLocalizacao = informouLatitude || informouLongitude || informouPrecisao;
    const setorSnapshot = await adminDb.collection("setores").doc(usuario?.setorId).get();
    const dadosSetor = setorSnapshot.data();
    if (!setorSnapshot.exists || dadosSetor?.ativo !== true) {
      return NextResponse.json({ erro: "O setor do usuário não está ativo.", codigo: "SETOR_INATIVO" }, { status: 400 });
    }
    if (localizacaoObrigatoria && (!informouLatitude || !informouLongitude || !informouPrecisao)) {
      return NextResponse.json({ erro: "Não foi possível verificar sua localização. Permita o acesso à localização para registrar o ponto.", codigo: "LOCALIZACAO_OBRIGATORIA" }, { status: 400 });
    }
    if (informouLocalizacao && (!informouLatitude || !informouLongitude || !informouPrecisao || !coordenadasValidas({ latitude: body.latitude!, longitude: body.longitude! }) || !Number.isFinite(body.precisaoMetros) || body.precisaoMetros! < 0)) {
      return NextResponse.json({ erro: "Localização inválida.", codigo: "LOCALIZACAO_INVALIDA" }, { status: 400 });
    }
    if (localizacaoObrigatoria && body.precisaoMetros! > PRECISAO_MAXIMA_METROS) {
      return NextResponse.json({ erro: "A localização não tem precisão suficiente.", codigo: "PRECISAO_BAIXA" }, { status: 400 });
    }

    const localTrabalho = localTrabalhoDoUsuario(usuario?.ouvidoria);

    let distanciaMetros: number | undefined;
    let localizacaoValidada = false;
    let metodoGeolocalizacao: "GEOLOCATION" | "GEOLOCATION_FORA_DO_RAIO" | "GEOLOCATION_PRECISAO_BAIXA" | "NO_GEOLOCATION_DESKTOP" = "NO_GEOLOCATION_DESKTOP";
    if (informouLocalizacao) {
      metodoGeolocalizacao = "GEOLOCATION";
      {
        const raioMetros = localTrabalho.raioMetros;
        distanciaMetros = distanciaEmMetros(
          { latitude: body.latitude!, longitude: body.longitude! },
          { latitude: localTrabalho.latitude, longitude: localTrabalho.longitude }
        );
        if (localizacaoObrigatoria && distanciaMetros > raioMetros) {
          return NextResponse.json({ erro: `Você está fora da área permitida. Distância aproximada: ${Math.round(distanciaMetros)} metros.`, codigo: "FORA_DO_RAIO", distanciaMetros: Math.round(distanciaMetros) }, { status: 403 });
        }
        localizacaoValidada = body.precisaoMetros! <= PRECISAO_MAXIMA_METROS && distanciaMetros <= raioMetros;
        metodoGeolocalizacao = localizacaoValidada ? "GEOLOCATION" : body.precisaoMetros! > PRECISAO_MAXIMA_METROS ? "GEOLOCATION_PRECISAO_BAIXA" : "GEOLOCATION_FORA_DO_RAIO";
      }
    }

    const registroRef = adminDb.collection("registros_ponto").doc(idRegistroPonto(uid, body.data, body.tipo));
    await adminDb.runTransaction(async (transaction) => {
      const registroSnapshot = await transaction.get(registroRef);
      if (registroSnapshot.exists) throw new Error("REGISTRO_JA_EXISTE");
      // Depois da SAIDA (normal ou antecipada) o dia está encerrado: nenhum
      // outro registro é aceito, mesmo os de almoço que ficaram faltando.
      if (body.tipo !== "SAIDA") {
        const saida = await transaction.get(adminDb.collection("registros_ponto").doc(idRegistroPonto(uid, body.data!, "SAIDA")));
        if (saida.exists) throw new Error("DIA_ENCERRADO");
      }
      // A saída antecipada só exige a ENTRADA; a saída normal segue a
      // sequência completa.
      const tipoAnterior = saidaAntecipada ? "ENTRADA" : TIPO_ANTERIOR[body.tipo!];
      if (tipoAnterior) {
        const anterior = await transaction.get(adminDb.collection("registros_ponto").doc(idRegistroPonto(uid, body.data!, tipoAnterior)));
        if (!anterior.exists) throw new Error("SEQUENCIA_INVALIDA");
      }
      const dadosRegistro: Record<string, unknown> = {
        usuarioId: uid,
        setorId: usuario?.setorId,
        tipo: body.tipo,
        data: body.data,
        dataHora: FieldValue.serverTimestamp(),
        origem: "web",
        editadoPorCorrecao: false,
        metodoGeolocalizacao,
        criadoEm: Timestamp.now(),
      };
      if (saidaAntecipada) {
        dadosRegistro.saidaAntecipada = true;
        dadosRegistro.motivoSaidaAntecipada = motivoSaidaAntecipada;
      }
      if (informouLocalizacao) {
        dadosRegistro.latitude = body.latitude;
        dadosRegistro.longitude = body.longitude;
        dadosRegistro.precisaoMetros = body.precisaoMetros;
        if (distanciaMetros !== undefined) dadosRegistro.distanciaMetros = Math.round(distanciaMetros);
        dadosRegistro.localTrabalhoId = localTrabalho.id;
        dadosRegistro.geolocalizacaoValidada = localizacaoValidada;
      }
      transaction.create(registroRef, dadosRegistro);
    });
    return NextResponse.json({ ok: true, ...(distanciaMetros !== undefined ? { distanciaMetros: Math.round(distanciaMetros) } : {}) }, { status: 201 });
  } catch (erro) {
    const codigo = (erro as Error).message;
    if (codigo === "REGISTRO_JA_EXISTE") return NextResponse.json({ erro: "Este ponto já foi registrado.", codigo }, { status: 409 });
    if (codigo === "DIA_ENCERRADO") return NextResponse.json({ erro: "Sua jornada de hoje já foi encerrada.", codigo }, { status: 409 });
    if (codigo === "SEQUENCIA_INVALIDA") return NextResponse.json({ erro: "A sequência de registros não é válida.", codigo }, { status: 400 });
    const mensagem = codigo ?? "";
    if (mensagem.includes("inativo") || mensagem.includes("não encontrado") || mensagem.includes("não verificado")) return NextResponse.json({ erro: "Acesso negado." }, { status: 403 });
    return NextResponse.json({ erro: "Não foi possível registrar o ponto." }, { status: 500 });
  }
}