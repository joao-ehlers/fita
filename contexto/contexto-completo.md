# Handbook do Projeto Portal Acadêmico

Documento interno de referência. Versão 4.2. Última revisão pelo time de produto.

> Este arquivo é usado no trabalho como a versão "arquivo inteiro" do teste de
> curadoria de contexto. Ele é propositalmente longo e cheio de informação que
> não tem relação nenhuma com o áudio transcrito.

## 1. Visão geral do produto

O Portal Acadêmico é o sistema pelo qual alunos, professores e coordenação
acessam matrícula, notas, frequência, histórico e comunicados. Substituiu o
sistema legado SIGA em janeiro do ano passado. Atende hoje cerca de onze mil
alunos ativos distribuídos em quatro campi.

O produto se divide em três frentes:

- Portal do Aluno: matrícula, boletim, frequência, requerimentos.
- Portal do Professor: lançamento de notas, diário de classe, plano de ensino.
- Painel da Coordenação: relatórios, aprovação de requerimentos, gestão de turmas.

## 2. Times e responsabilidades

| Time         | Responsável        | Escopo                                  |
| ------------ | ------------------ | --------------------------------------- |
| Plataforma   | Ricardo Amâncio    | Autenticação, API gateway, observação    |
| Acadêmico    | Beatriz Nogueira   | Matrícula, histórico, integrações MEC    |
| Experiência  | Caio Vilanova      | Front-end web e app, design system       |
| Dados        | Helena Kuroda      | ETL, relatórios, indicadores de evasão   |
| Infra        | Marcelo Pires      | Kubernetes, pipelines, custos de nuvem   |
| Suporte      | Tatiana Reis       | Atendimento nível 1 e 2, base de artigos |

O time de Plataforma é dono do contrato de autenticação e qualquer mudança em
escopo de token precisa passar por revisão dele. O time Acadêmico é o único que
pode alterar as regras de deferimento de matrícula, porque essas regras têm
efeito legal e são auditadas pelo MEC.

## 3. Arquitetura

O sistema é um monólito modular em Java com Spring Boot, servindo uma API REST
consumida por um front-end React. O banco principal é PostgreSQL 15, com réplica
de leitura para relatórios. Filas em RabbitMQ para processamento assíncrono de
histórico e emissão de documentos. Cache em Redis.

A autenticação usa Keycloak como provedor de identidade, com login federado pelo
Active Directory da instituição. Sessões duram oito horas. Tokens de acesso
duram quinze minutos e são renovados por refresh token.

Deploy em Kubernetes gerenciado, três ambientes: desenvolvimento, homologação e
produção. Pipelines no GitLab CI. Observabilidade com Prometheus, Grafana e
Loki. Alertas roteados para o canal de plantão.

## 4. Convenções de código

- Java: formatação com Spotless, padrão Google Java Format modificado para 120
  colunas. Nome de pacote sempre no singular.
- Camadas: controller, service, repository. Controller nunca acessa repository
  direto. Regra de negócio mora no service, nunca na entidade.
- DTO de entrada e DTO de saída são classes separadas, mesmo quando idênticas.
- Migrations com Flyway, nomeadas `V{timestamp}__descricao_em_snake_case.sql`.
  Migration nunca é editada depois de mesclada, só corrigida por uma nova.
- Front-end: TypeScript estrito, componentes funcionais, sem classe. Estado de
  servidor no React Query, estado local no useState. Nada de Redux em código
  novo.
- Commits seguem Conventional Commits. Branch a partir de `develop`, merge por
  merge request com no mínimo duas aprovações.
- Cobertura mínima de testes de 70% em módulos novos. O gate quebra o pipeline.

## 5. Glossário

| Termo | Significado                                                        |
| ----- | ------------------------------------------------------------------ |
| RA    | Registro Acadêmico, identificador único do aluno                    |
| DP    | Dependência, disciplina reprovada que precisa ser cursada de novo   |
| CH    | Carga horária                                                      |
| PPC   | Projeto Pedagógico de Curso                                        |
| NDE   | Núcleo Docente Estruturante                                        |
| ENADE | Exame Nacional de Desempenho dos Estudantes                        |
| SLA   | Prazo acordado de resposta ou resolução                            |
| MR    | Merge request                                                      |
| Grade | Conjunto de disciplinas de um período do curso                     |
| Trava | Bloqueio de matrícula por pendência financeira ou documental       |

## 6. Ata da reunião anterior

Presentes: Ricardo, Beatriz, Caio, Helena, Marcelo.

Discutiu-se o incidente do dia 12, quando a fila de emissão de histórico
acumulou onze mil mensagens depois que um job de reprocessamento foi disparado
duas vezes. O problema foi mitigado aumentando o número de consumidores, mas a
causa raiz é a falta de idempotência no consumidor. Marcelo abriu tarefa para
adicionar chave de deduplicação.

Beatriz relatou que a integração com o MEC voltou a falhar por causa de mudança
no certificado do lado deles. Foi combinado que o certificado passa a ser
monitorado com alerta de trinta dias de antecedência.

Caio apresentou a proposta de migração do design system para tokens em CSS
custom properties. Aprovada, com execução prevista para dois sprints.

Helena levantou que o indicador de evasão está com defasagem de sete dias porque
o ETL roda semanalmente. Ficou de avaliar mudança para execução diária, com
atenção ao custo de leitura na réplica.

Ricardo lembrou que a rotação de segredos está atrasada e precisa acontecer
antes do fim do trimestre.

## 7. Política de atendimento e SLA

Chamados são classificados em quatro severidades. Severidade 1 é indisponibilidade
total em produção, com resposta em quinze minutos e resolução esperada em quatro
horas. Severidade 2 é funcionalidade crítica degradada, resposta em uma hora.
Severidade 3 é problema com contorno disponível, resposta em um dia útil.
Severidade 4 é dúvida ou melhoria, resposta em três dias úteis.

Período de matrícula é considerado janela crítica: durante as duas semanas de
matrícula, nenhum deploy é feito em produção sem aprovação da coordenação, e o
plantão passa a ter duas pessoas por turno em vez de uma.

## 8. Ambiente de desenvolvimento

Requisitos: Java 21, Node 20, Docker, Docker Compose. O repositório tem um
`docker-compose.dev.yml` que sobe Postgres, Redis, RabbitMQ e Keycloak já
populados com dados de exemplo. O seed cria três usuários de teste: um aluno,
um professor e um coordenador, todos com senha padrão de desenvolvimento.

Para rodar os testes de integração é preciso ter o Docker rodando, porque a
suíte usa Testcontainers. A primeira execução baixa as imagens e pode demorar.

Variáveis de ambiente ficam no `.env.local`, que nunca é commitado. O arquivo
`.env.example` lista todas as chaves necessárias com valores fictícios.

## 9. Processo de release

Releases acontecem às terças e quintas, sempre pela manhã. O responsável do dia
é definido na escala do time de Infra. Antes do deploy é obrigatório conferir
que o board não tem tarefa em "aguardando validação" que dependa daquela versão.

Rollback é feito pelo pipeline, revertendo para a imagem anterior. Migration
nunca é revertida automaticamente, exige intervenção manual e comunicação no
canal de incidentes.

## 10. Roadmap do trimestre

- Idempotência nos consumidores de fila
- Monitoramento de expiração de certificados
- Migração do design system para tokens
- Estudo de viabilidade do ETL diário
- Rotação de segredos
- App móvel do aluno, fase de descoberta
- Acessibilidade, auditoria completa nas telas de matrícula
