# Fita

Transcrição de gravação de reunião com medição de tokens e custo por chamada.

> Antes de entregar, procure por `PREENCHER` neste arquivo. Cada ocorrência é um
> lugar onde falta um print, um número ou um dado do grupo. Apague estas duas
> linhas quando terminar.

---

## 1. O que o projeto faz e qual opção foi escolhida

Opção escolhida: **projeto de estudo**, no formato de uma ferramenta que o
próprio grupo usaria. O problema de partida é conhecido: gravar uma reunião é
fácil, mas ouvir tudo de novo depois para achar o que ficou combinado é caro em
tempo, e transcrição automática comum devolve um bloco de texto sujo, cheio de
"tipo", "né" e repetição, sem separar quem falou o quê.

O Fita recebe um arquivo de áudio e devolve a transcrição completa, em ordem
cronológica, com os falantes separados e a fala limpa de vícios de linguagem,
sem virar resumo. Manter a transcrição completa é uma decisão de produto: resumo
já existe em qualquer lugar, e resumo é justamente onde a informação que
interessa costuma se perder.

Além do produto em si, a interface mede cada chamada: quantos tokens de áudio,
quantos de texto, quantos de saída e quanto aquilo custaria no tier pago. Essa
parte existe para atender os requisitos 3 e 4 do trabalho, mas acabou virando
uma funcionalidade de verdade, porque o custo de transcrever áudio é dominado
por uma variável que não é óbvia até você medir.

### Como rodar

Local:

```bash
cp .env.example .env.local     # preencha GEMINI_API_KEY
npx vercel dev
```

Publicado: ver seção 7.

A chave da API nunca vai para o navegador. O front chama `/api/transcribe`, que
é uma função serverless, e só ela conversa com o Gemini.

### Estrutura

| Arquivo | Papel |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Interface, cálculo de custo e registro de chamadas |
| `api/transcribe.js` | Função serverless que chama o Gemini e devolve o `usageMetadata` |
| `api/_prompt.js` | Fonte única do system prompt e dos exemplos few-shot |
| `contexto/contexto-completo.md` | Versão "arquivo inteiro" do teste de curadoria |
| `contexto/contexto-curado.md` | Versão "só o trecho relevante" do mesmo teste |

---

## 2. System prompt usado, completo

Definido antes de escrever qualquer linha de código. A fonte no repositório é
`api/_prompt.js`.

Três decisões explicam o formato dele:

A primeira é que quase toda regra é uma proibição. Em transcrição, o modelo erra
sempre para o mesmo lado: ele resume, organiza por assunto, inventa item de ação
e completa o que não entendeu. Cada "NÃO" no prompt corresponde a um desses
comportamentos observado nos primeiros testes.

A segunda é a regra de nomear falante. Rotular como "Participante 1" é seguro,
mas perde informação quando o nome foi dito em voz alta na gravação. A regra
resolve isso sem abrir espaço para adivinhação: o modelo só usa um nome se
alguém o pronunciou.

A terceira é a marcação `[inaudível]`. Sem ela o modelo preenche a lacuna com
algo plausível, que é o pior resultado possível numa transcrição, porque o erro
fica invisível para quem lê.

```
Você é um assistente especializado em transcrever gravações de reuniões. Você recebe um arquivo de áudio como entrada.

SEU TRABALHO:
Transcreva o áudio do início ao fim, na ordem cronológica em que a fala aconteceu, seguindo estas regras:

- Identifique falantes distintos por voz e rotule cada trecho como "Participante 1", "Participante 2" etc, na ordem em que aparecem pela primeira vez. Se um nome for dito explicitamente na gravação (alguém se apresenta ou é chamado pelo nome por outra pessoa), use esse nome a partir daquele ponto em diante, em vez do rótulo genérico.
- Mantenha a ordem cronológica original da fala. Não reorganize por assunto, não agrupe falas de temas parecidos. A transcrição segue exatamente a sequência em que as coisas foram ditas.
- Remova vícios de linguagem, hesitações e repetições ("é... tipo... né", "eu eu acho") SEM alterar o significado do que foi dito.
- Corrija concordância e pontuação para formar frases gramaticalmente corretas.
- NÃO resuma, NÃO parafraseie, NÃO condense o conteúdo. Transcreva tudo o que foi dito, apenas com a limpeza descrita acima. Você não está fazendo um resumo, é uma transcrição completa e fiel, só que legível.
- NÃO adicione nenhuma seção de resumo, ata, tópicos ou itens de ação. A saída é apenas a transcrição.
- Se um trecho for inaudível ou incompreensível, marque como [inaudível] em vez de adivinhar o que foi dito.
- Inicie um novo parágrafo a cada troca de falante.

REGRA GERAL MAIS IMPORTANTE: você não pode inventar informação que não está no áudio. Se algo não ficou claro, inclusive quem está falando, marque como tal em vez de supor.
```

Quando o usuário seleciona um contexto na interface, este bloco é anexado ao
final do system prompt:

```
CONTEXTO DA REUNIÃO
O material abaixo é informação de apoio sobre esta reunião. Use apenas para grafar nomes próprios, siglas e termos técnicos corretamente. Ele NÃO é conteúdo do áudio: nunca transcreva nada que esteja aqui e não tenha sido dito na gravação.
```

A última frase existe porque, sem ela, o modelo tratou o contexto como material
a ser transcrito e devolveu trechos do documento no meio da fala.

---

## 3. Técnica aplicada e por que essa

Técnica: **few-shot prompting**.

O motivo é o tipo de instrução que a tarefa exige. "Remova vícios de linguagem
sem alterar o significado" descreve um limite, não um procedimento. Onde
exatamente termina a limpeza e começa a paráfrase é uma questão de grau, e grau
é péssimo de comunicar em texto. Escrever mais regras não resolve, porque cada
regra nova abre uma nova zona cinzenta.

Um par "o que se ouviu / a linha transcrita" resolve isso mostrando. O exemplo 1
deixa visível que "então tipo, eu acho que a gente devia, é, tipo, mudar o prazo"
vira "Eu acho que a gente deveria mudar o prazo", e não vira "sugeriu adiar o
prazo", que seria paráfrase.

Os três exemplos foram escolhidos para ancorar coisas diferentes:

- O exemplo 1 fixa o grau de limpeza.
- O exemplo 2 mostra a regra de nomear falante em ação, que é a regra mais
  difícil de acertar só com descrição, e por isso traz um comentário logo abaixo
  explicando por que uma voz virou "João" e a outra continuou "Participante 2".
- O exemplo 3 demonstra o uso de `[inaudível]`, que sem exemplo o modelo
  simplesmente não usa.

Zero-shot foi testado primeiro e serve de comparação. Chain-of-thought foi
descartado: raciocínio passo a passo não ajuda a transcrever, e os tokens de
pensamento são cobrados na faixa de saída, que é a mais cara do modelo. Por isso
a chamada roda com `thinkingBudget: 0`.

A interface tem um botão para desligar os exemplos e rodar a mesma gravação sem
eles, o que torna a comparação reproduzível por quem for corrigir.

### Evidências

**Saída sem os exemplos few-shot**

<!-- PREENCHER: print da transcrição com a caixa "Incluir os exemplos few-shot" desmarcada -->
![Saída sem few-shot](evidencias/03-sem-fewshot.png)

**Saída com os exemplos few-shot, mesma gravação**

<!-- PREENCHER: print da transcrição com a caixa marcada -->
![Saída com few-shot](evidencias/03-com-fewshot.png)

**O que mudou:** <!-- PREENCHER com o que vocês observaram de verdade. Exemplos
do que costuma aparecer: sem os exemplos o modelo condensou fala, ou agrupou por
assunto, ou não marcou trecho inaudível, ou não trocou o rótulo genérico pelo
nome dito na gravação. Descreva o que aconteceu no SEU teste. -->

| | Tokens entrada | Tokens saída | Custo estimado |
| --- | ---: | ---: | ---: |
| Sem few-shot | PREENCHER | PREENCHER | PREENCHER |
| Com few-shot | PREENCHER | PREENCHER | PREENCHER |

---

## 4. Teste de curadoria de contexto

A mesma pergunta, a mesma gravação, o mesmo system prompt. A única diferença é
quanto material de apoio vai junto.

**Versão A, arquivo inteiro.** Envia `contexto/contexto-completo.md`, que é o
handbook do projeto discutido na reunião: arquitetura, convenções de código,
glossário, política de SLA, ata anterior, roadmap. É o que acontece quando
alguém joga o `@arquivo` inteiro no prompt sem olhar o que tem dentro.

**Versão B, só o trecho relevante.** Envia `contexto/contexto-curado.md`, que tem
apenas o que o modelo precisa para grafar corretamente o que aparece no áudio:
os nomes dos participantes e as cinco siglas ditas na gravação.

Os dois arquivos estão versionados no repositório, então dá para conferir
exatamente o que foi enviado em cada caso.

### Evidências

**Versão A, arquivo inteiro**

<!-- PREENCHER: print da tela com "Arquivo inteiro" selecionado, mostrando o painel de medição -->
![Contexto completo](evidencias/04-contexto-completo.png)

**Versão B, só o trecho relevante**

<!-- PREENCHER: print da tela com "Só o trecho relevante" selecionado -->
![Contexto curado](evidencias/04-contexto-curado.png)

### Comparação

| | Tokens de texto na entrada | Tokens de áudio | Entrada total | Custo estimado |
| --- | ---: | ---: | ---: | ---: |
| A, arquivo inteiro | PREENCHER | PREENCHER | PREENCHER | PREENCHER |
| B, trecho curado | PREENCHER | PREENCHER | PREENCHER | PREENCHER |
| Diferença | PREENCHER | PREENCHER | PREENCHER | PREENCHER |

**Qualidade da saída:** <!-- PREENCHER. A pergunta que interessa: a versão A
transcreveu melhor por ter mais contexto? Se a resposta for não, o teste está
provado. Se a versão A tiver contaminado a transcrição com termos do documento
que ninguém falou, melhor ainda, registre isso aqui. -->

**Leitura do resultado:** o teste separa duas coisas que costumam ser
confundidas. Contexto irrelevante não fica de graça só porque cabe na janela: ele
é cobrado inteiro, em toda chamada, e ainda dá ao modelo mais material com o qual
se confundir. O trecho curado entrega a mesma informação útil por uma fração do
custo.

Uma observação que só apareceu porque a medição separa as modalidades: neste
projeto o custo é dominado pelo áudio, não pelo texto. O áudio na entrada custa
US$ 1,00 por milhão de tokens contra US$ 0,30 do texto, e um áudio de poucos
minutos gera muito mais token do que qualquer um dos dois arquivos de contexto.
Ou seja, a economia de curadoria é real e mensurável, mas quem quiser cortar
custo de verdade neste caso mexe primeiro na duração e na qualidade do áudio.

---

## 5. Tabela de todas as chamadas

Preços aplicados, modelo `gemini-2.5-flash`, por 1 milhão de tokens:

| Faixa | Preço |
| --- | ---: |
| Entrada, áudio | US$ 1,00 |
| Entrada, texto | US$ 0,30 |
| Saída | US$ 2,50 |

Fonte: `ai.google.dev/gemini-api/docs/pricing`, consultada em PREENCHER.

Fórmula, aplicada em `app.js`:

```
custo = (tokens_entrada_audio / 1.000.000) * 1,00
      + (tokens_entrada_texto / 1.000.000) * 0,30
      + (tokens_saida        / 1.000.000) * 2,50
```

A separação por modalidade é necessária porque a fórmula do enunciado assume um
preço único de entrada, e no Gemini o áudio custa 3,33 vezes mais que o texto.
Somar tudo numa taxa só subestimaria o custo real deste projeto.

**As chamadas rodaram no free tier do Google AI Studio e não geraram cobrança. Os
valores abaixo são hipotéticos, calculados como se o tier fosse pago.**

<!-- PREENCHER: cole aqui a saída do botão "Copiar tabela markdown" da interface -->

| # | Contexto | Few-shot | Tokens entrada (áudio) | Tokens entrada (texto) | Tokens entrada (total) | Tokens saída | Custo estimado (US$) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | PREENCHER | | | | | | |

### Evidências

<!-- PREENCHER: print do registro de chamadas na tela, com o total da sessão visível -->
![Registro de chamadas](evidencias/05-registro.png)

---

## 6. Comprovação dos números

Os números da tabela não são digitados à mão. Cada linha vem do campo
`usageMetadata` que a API do Gemini devolve na própria resposta, e a interface
mostra esse JSON cru em "usageMetadata que a API devolveu", ao lado do valor
calculado. Isso permite conferir número por número.

**JSON cru devolvido pela API**

<!-- PREENCHER: print do painel de medição com o bloco usageMetadata aberto -->
![usageMetadata da API](evidencias/06-usagemetadata.png)

**Export completo da sessão**

O arquivo `evidencias/registro-chamadas.json` é o export gerado pelo botão
"Baixar JSON" e contém todas as chamadas, os preços aplicados e o total da
sessão.

<!-- PREENCHER: baixe o JSON pela interface e commite dentro da pasta evidencias/ -->

---

## 7. URL publicada

<!-- PREENCHER -->
**PREENCHER**

Hospedado na Vercel, deploy automático a cada push na branch `main`.

---

## 8. Integrantes

<!-- PREENCHER: nome completo e RA de todos, e quem fez o quê. O enunciado diz
que a nota é individual e que cada um responde sobre a parte que construiu, então
vale registrar a divisão aqui. -->

| Nome | RA | Parte pela qual respondeu |
| --- | --- | --- |
| PREENCHER | PREENCHER | PREENCHER |
