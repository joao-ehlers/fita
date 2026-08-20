# Guia de execução

Arquivo de trabalho interno do grupo. Não faz parte da entrega, pode apagar antes
de mandar ou deixar, tanto faz.

A ordem abaixo importa. O erro que o próprio enunciado avisa é codar tudo e
depois tentar reconstruir os dados. Aqui os dados saem prontos porque a
ferramenta loga cada chamada enquanto vocês testam.

---

## Passo 1. Chave da API

Em `aistudio.google.com/apikey`, crie uma chave. Free tier, custo zero de
verdade. O README já deixa claro que o custo calculado é hipotético.

## Passo 2. Repositório no GitHub

O enunciado exige GitHub, não GitLab. Sem isso e sem o colaborador, não conta
como entregue.

```bash
cd fita
git init
git add .
git commit -m "feat: transcritor de reuniao com medicao de custo"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/fita.git
git push -u origin main
```

Confira antes do push que `.env.local` não está na lista do `git status`. O
`.gitignore` já cobre, mas confira.

Depois: `Settings > Collaborators > Add people`, adicione **@pedrosatin**.
Obrigatório mesmo com repositório público.

## Passo 3. Deploy na Vercel

Em `vercel.com/new`, importe o repositório. Framework: Other. Não mexa em build
command nem em output directory, o projeto é estático e a Vercel reconhece a
pasta `/api` sozinha.

Antes de clicar em Deploy, abra **Environment Variables** e adicione:

| Nome | Valor |
| --- | --- |
| `GEMINI_API_KEY` | sua chave |

Deploy. A URL sai pronta e é essa que vai na seção 7 do README.

Se esquecer a variável, o app sobe e dá erro claro na tela dizendo que a chave
não está configurada. Adicione a variável e faça um redeploy.

## Passo 4. Gravar o áudio

Precisa de uma gravação real. O jeito mais rápido é o próprio grupo gravar uma
reunião de três a cinco minutos falando sobre o projeto do handbook que está em
`contexto/contexto-completo.md`, que é fictício mas serve.

Faça o áudio testar as regras do prompt, senão não dá pra mostrar nada na
apresentação:

- Três ou quatro pessoas falando, para o modelo ter que separar vozes.
- Alguém chama outra pessoa pelo nome em voz alta, no meio da conversa, e não no
  começo. Isso testa a regra de trocar "Participante 2" pelo nome a partir dali.
- Fale sujo de propósito: "é... tipo... né", frase começada e abandonada,
  gente falando por cima. É isso que o few-shot está resolvendo.
- Deixe um trecho propositalmente ruim, alguém falando longe do microfone ou com
  barulho por cima. É o teste do `[inaudível]`.
- Cite duas ou três siglas do glossário: RA, DP, MR, trava.

Exporte em mp3 mono, 64 kbps. Cinco minutos dão cerca de 2,3 MB, dentro do
limite. Se passar de 3,5 MB o app avisa antes de enviar.

## Passo 5. Rodar os testes na ordem, tirando print de cada um

Cinco chamadas resolvem tudo que o README pede. Faça na ordem e tire o print
logo depois de cada uma, não no final.

| # | Contexto | Few-shot | Print para | Vai na seção |
| --- | --- | --- | --- | --- |
| 1 | Nenhum | desligado | transcrição | 3 |
| 2 | Nenhum | ligado | transcrição | 3 |
| 3 | Arquivo inteiro | ligado | tela com o painel de medição | 4 |
| 4 | Só o trecho relevante | ligado | tela com o painel de medição | 4 |
| 5 | qualquer | ligado | painel com o `usageMetadata` aberto | 6 |

No fim, um print do registro de chamadas inteiro com o total da sessão, que é a
evidência da seção 5.

Salve os prints em `evidencias/` com os nomes que o README já referencia:

```
evidencias/03-sem-fewshot.png
evidencias/03-com-fewshot.png
evidencias/04-contexto-completo.png
evidencias/04-contexto-curado.png
evidencias/05-registro.png
evidencias/06-usagemetadata.png
evidencias/registro-chamadas.json
```

## Passo 6. Preencher o README

Busque por `PREENCHER` no arquivo. Cada ocorrência é um buraco.

Os dois botões da interface fazem a parte chata:

- "Copiar tabela markdown" gera a tabela pronta da seção 5.
- "Baixar JSON" gera o `registro-chamadas.json` da seção 6.

Confira o preço na página oficial no dia da entrega e anote a data no README. Se
tiver mudado, edite o objeto `PRECO` no topo do `app.js` e rode as chamadas de
novo.

Commite os prints e o README preenchido. A Vercel republica sozinha.

---

## O que provavelmente vai ser perguntado na apresentação

O enunciado avisa que cada um responde sobre a própria parte. Vale cada um saber
responder pelo menos isto sobre o que fez:

**Sobre o prompt.** Por que few-shot e não chain-of-thought. A resposta curta:
CoT serve para tarefa com raciocínio intermediário, transcrição não tem, e
token de pensamento é cobrado como saída, a faixa mais cara. Few-shot resolve o
problema real, que é comunicar um grau de limpeza que descrição em texto não
comunica bem.

**Sobre o contexto.** Por que o arquivo inteiro é pior. Não é só o custo maior:
o modelo passa a ter material que não foi dito na gravação e pode misturar. Se
isso tiver acontecido no teste de vocês, é o melhor argumento que existe, mostrem
o print.

**Sobre os números.** De onde vem o token. Resposta: do campo `usageMetadata` da
resposta da API, não de estimativa. A interface mostra o JSON cru ao lado do
número calculado justamente para isso poder ser conferido ao vivo.

**Sobre o custo.** Por que áudio e texto entram com preços diferentes. Porque a
tabela do Gemini cobra US$ 1,00 por milhão de token de áudio e US$ 0,30 por
milhão de token de texto. A fórmula do enunciado assume preço único de entrada,
então foi preciso desmembrar para o número sair certo.

**Sobre o deploy.** Por que a chave não está no front. Porque qualquer coisa no
navegador é pública. A chamada passa por uma função serverless em `/api`, e a
chave vive numa variável de ambiente na Vercel.

**Sobre o produto.** Por que transcrição completa e não resumo. Porque resumo
descarta justamente o detalhe que se vai procurar depois, e o prompt tem uma
regra explícita proibindo o modelo de resumir, que foi o comportamento que ele
teve por conta própria nos primeiros testes.
