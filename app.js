/* ------------------------------------------------------------------
   TABELA DE PREÇOS
   Gemini 2.5 Flash, tier pago, dólares por 1 milhão de tokens.
   Fonte: ai.google.dev/gemini-api/docs/pricing
   Conferir antes de entregar: se o preço mudou, é só editar aqui e o
   registro inteiro é recalculado na próxima chamada.
   Áudio na entrada custa mais que texto, e é isso que domina o custo
   deste projeto.
------------------------------------------------------------------- */
const PRECO = {
  modelo: "gemini-2.5-flash",
  inputTexto: 0.30,
  inputAudio: 1.00,
  output: 2.50,
  conferidoEm: "conferir na data da entrega",
};

const LIMITE_MB = 3.5;
const CHAVE_ARMAZENAMENTO = "fita.registro.v1";

const contextos = { nenhum: "", completo: null, curado: null };
let registro = [];
let arquivoAtual = null;

/* ---------------- atalhos ---------------- */
const $ = (id) => document.getElementById(id);
const num = (n) => n.toLocaleString("pt-BR");
const dolar = (v) => "US$ " + v.toFixed(6);

/* ---------------- carregar contextos ---------------- */
async function carregarContextos() {
  for (const nome of ["completo", "curado"]) {
    try {
      const r = await fetch(`contexto/contexto-${nome}.md`);
      contextos[nome] = r.ok ? await r.text() : "";
    } catch {
      contextos[nome] = "";
    }
    const alvo = document.querySelector(`[data-med="${nome}"]`);
    if (alvo) alvo.textContent = num(contextos[nome].length) + " car.";
  }
  atualizarPreview();
}

function modoContexto() {
  return document.querySelector('input[name="ctx"]:checked').value;
}

function atualizarPreview() {
  const modo = modoContexto();
  const txt = contextos[modo] || "";
  $("previewCtx").textContent = txt.trim()
    ? txt
    : "Nenhum contexto selecionado. Só o system prompt e o áudio são enviados.";
}

/* ---------------- arquivo de áudio ---------------- */
$("arquivo").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;

  const mb = f.size / (1024 * 1024);
  if (mb > LIMITE_MB) {
    mostrarStatus(
      `O arquivo tem ${mb.toFixed(1)} MB e o limite de envio é ${LIMITE_MB} MB. Exporte o áudio em mp3 mono a 64 kbps e tente de novo.`,
      "erro"
    );
    return;
  }

  arquivoAtual = f;
  $("dzTitulo").textContent = f.name;
  $("dzNota").textContent = `${mb.toFixed(2)} MB · ${f.type || "tipo não informado"}`;
  $("dropzone").classList.add("carregado");
  $("rodar").disabled = false;
  mostrarStatus("");
});

function lerBase64(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result.split(",")[1]);
    fr.onerror = () => rej(new Error("Não foi possível ler o arquivo."));
    fr.readAsDataURL(file);
  });
}

/* ---------------- chamada ---------------- */
$("rodar").addEventListener("click", async () => {
  if (!arquivoAtual) return;

  const modo = modoContexto();
  const fewshot = $("fewshot").checked;

  $("rodar").disabled = true;
  $("rodar").textContent = "Transcrevendo...";
  mostrarStatus("Enviando o áudio. Uma gravação de cinco minutos leva cerca de meio minuto.", "trabalhando");

  try {
    const audioBase64 = await lerBase64(arquivoAtual);

    const resp = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioBase64,
        mimeType: arquivoAtual.type || "audio/mpeg",
        useFewShot: fewshot,
        contextText: contextos[modo] || "",
      }),
    });

    const dados = await resp.json();
    if (!resp.ok) throw new Error(dados.error || "A chamada falhou.");

    const custo = calcularCusto(dados.usage);

    mostrarTranscricao(dados.text);
    mostrarMedicao(dados.usage, custo, dados.usageMetadataBruto);

    registro.push({
      n: registro.length + 1,
      quando: new Date().toISOString(),
      arquivo: arquivoAtual.name,
      contexto: modo,
      fewshot,
      modelo: dados.model,
      ...dados.usage,
      custo,
    });
    salvar();
    desenharTabela();

    mostrarStatus(`Pronto em ${(dados.elapsedMs / 1000).toFixed(1)} s.`, "");
  } catch (err) {
    mostrarStatus(err.message, "erro");
  } finally {
    $("rodar").disabled = false;
    $("rodar").textContent = "Transcrever";
  }
});

/* ---------------- custo ---------------- */
function calcularCusto(u) {
  // Tokens de raciocínio, quando existem, são cobrados na faixa de saída.
  const saida = (u.output || 0) + (u.thoughts || 0);
  return (
    (u.inputAudio / 1e6) * PRECO.inputAudio +
    (u.inputText / 1e6) * PRECO.inputTexto +
    (saida / 1e6) * PRECO.output
  );
}

/* ---------------- exibição ---------------- */
function mostrarStatus(msg, classe = "") {
  const el = $("status");
  el.textContent = msg;
  el.className = "status " + classe;
}

function mostrarTranscricao(texto) {
  $("transcricao").textContent = texto;
  $("copiarTexto").hidden = false;
}

function mostrarMedicao(u, custo, bruto) {
  const linhas = [
    { nome: "Áudio", valor: u.inputAudio, cor: "var(--rec)" },
    { nome: "Texto", valor: u.inputText, cor: "var(--dado)" },
    { nome: "Saída", valor: u.output + u.thoughts, cor: "var(--dado-fraco)" },
  ];
  const maior = Math.max(...linhas.map((l) => l.valor), 1);

  $("barras").innerHTML = linhas
    .map(
      (l) => `
      <div class="linha-barra">
        <span class="lb-nome">${l.nome}</span>
        <span class="lb-trilha">
          <span class="lb-preenche" style="width:${(l.valor / maior) * 100}%;background:${l.cor}"></span>
        </span>
        <span class="lb-num">${num(l.valor)}</span>
      </div>`
    )
    .join("");

  $("totTokens").textContent = num(u.total);
  $("totCusto").textContent = dolar(custo);
  $("rawUsage").textContent = JSON.stringify(bruto, null, 2);
  $("medicao").hidden = false;
}

function desenharTabela() {
  const corpo = $("corpoTabela");

  if (!registro.length) {
    corpo.innerHTML = '<tr class="sem-dados"><td colspan="8">Nenhuma chamada registrada ainda.</td></tr>';
    $("rodapeTabela").hidden = true;
    return;
  }

  corpo.innerHTML = registro
    .map(
      (r) => `
      <tr>
        <td>${r.n}</td>
        <td><span class="marca-ctx ${r.contexto}">${rotuloCtx(r.contexto)}</span></td>
        <td>${r.fewshot ? "sim" : "não"}</td>
        <td class="num">${num(r.inputAudio)}</td>
        <td class="num">${num(r.inputText)}</td>
        <td class="num">${num(r.inputTotal)}</td>
        <td class="num">${num(r.output + r.thoughts)}</td>
        <td class="num">${r.custo.toFixed(6)}</td>
      </tr>`
    )
    .join("");

  const total = registro.reduce((s, r) => s + r.custo, 0);
  $("custoSessao").textContent = total.toFixed(6);
  $("rodapeTabela").hidden = false;
}

function rotuloCtx(c) {
  return { nenhum: "nenhum", completo: "arquivo inteiro", curado: "trecho curado" }[c] || c;
}

/* ---------------- registro ---------------- */
function salvar() {
  try {
    localStorage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(registro));
  } catch {
    /* sem armazenamento disponível, o registro só vive nesta aba */
  }
}

function restaurar() {
  try {
    registro = JSON.parse(localStorage.getItem(CHAVE_ARMAZENAMENTO) || "[]");
  } catch {
    registro = [];
  }
  desenharTabela();
}

/* ---------------- exportação ---------------- */
$("copiarTabela").addEventListener("click", () => {
  if (!registro.length) return mostrarStatus("Não há chamada registrada para exportar.", "erro");

  const cab =
    "| # | Contexto | Few-shot | Tokens entrada (áudio) | Tokens entrada (texto) | Tokens entrada (total) | Tokens saída | Custo estimado (US$) |\n" +
    "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |\n";

  const linhas = registro
    .map(
      (r) =>
        `| ${r.n} | ${rotuloCtx(r.contexto)} | ${r.fewshot ? "sim" : "não"} | ${r.inputAudio} | ${r.inputText} | ${r.inputTotal} | ${r.output + r.thoughts} | ${r.custo.toFixed(6)} |`
    )
    .join("\n");

  const total = registro.reduce((s, r) => s + r.custo, 0);
  const rodape = `\n| | | | | | | **Total da sessão** | **${total.toFixed(6)}** |`;

  copiar(cab + linhas + rodape, "Tabela copiada. Cole na seção 5 do README.");
});

$("baixarJson").addEventListener("click", () => {
  if (!registro.length) return mostrarStatus("Não há chamada registrada para exportar.", "erro");

  const conteudo = {
    modelo: PRECO.modelo,
    precosUsados: PRECO,
    geradoEm: new Date().toISOString(),
    custoTotalSessao: registro.reduce((s, r) => s + r.custo, 0),
    chamadas: registro,
  };

  const url = URL.createObjectURL(
    new Blob([JSON.stringify(conteudo, null, 2)], { type: "application/json" })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "registro-chamadas.json";
  a.click();
  URL.revokeObjectURL(url);
});

$("copiarTexto").addEventListener("click", () => {
  copiar($("transcricao").textContent, "Transcrição copiada.");
});

$("limpar").addEventListener("click", () => {
  if (!confirm("Apagar todas as chamadas registradas?")) return;
  registro = [];
  salvar();
  desenharTabela();
});

function copiar(texto, aviso) {
  navigator.clipboard.writeText(texto).then(
    () => mostrarStatus(aviso, ""),
    () => mostrarStatus("O navegador bloqueou a cópia. Selecione o texto na tela.", "erro")
  );
}

/* ---------------- início ---------------- */
document
  .querySelectorAll('input[name="ctx"]')
  .forEach((r) => r.addEventListener("change", atualizarPreview));

$("notaPreco").textContent =
  `Preços aplicados (${PRECO.modelo}, por 1M de tokens): ` +
  `entrada áudio US$ ${PRECO.inputAudio.toFixed(2)} · ` +
  `entrada texto US$ ${PRECO.inputTexto.toFixed(2)} · ` +
  `saída US$ ${PRECO.output.toFixed(2)}. ` +
  `Custo hipotético: as chamadas rodaram no free tier e não foram cobradas.`;

carregarContextos();
restaurar();
