# BH-RPP • R6B-P7 • Revisão de arquitetura e contrato Linux v0.1

12/12/2026 · Parecer técnico do assistente que preparou a P6. Revisão independente pendente.

**Decisão recomendada** — Aceitar a coordenação sintética nos limites do recibo. Manter bloqueada a qualificação operacional. A consolidação local arquiva a evidência e não amplia permissões.

## Evidência e proveniência

- P4 Linux Mint, branch `qualify/bh-rpp-keyring-r6b-p4-native`, commit `f278fb7575473c8fdaaa726286f682b1c949cf33`. O registro fornecido pelo operador mostra 69/69 testes e `BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE`.
- P5 local, branch `qualify/bh-rpp-keyring-r6b-p5-native`, commit `d0e1c050ed7e30d06551ebe87ca24d5e2e7edb03`. O operador registrou criação, localização, comparação e exclusão em chaveiro efêmero com D-Bus privado. SHA-256 do laboratório original `dc0ef8d15fb500501fe1206de415261d7e3a29f58e21044fb1bbab613a014e35`.
- P6, executor histórico `BH-RPP-P5-COMMIT-P6-LAB-v0.1.py`, SHA-256 `319a2b8ac61593102ea85676899d14e9e33e18e504688376bdb7ce5e3657246e`. O operador apresentou PASS para P6_PRIVATE_PROVIDER_CLOSED, P6_BROKER_BINDING_DENIAL, P6_BROKER_SYNTHETIC_ONLY e P6_SCOPED_SEQUENCE. A saída declara ZENODO_AUTHORIZATION=NONE e BH_RPP_GLOBAL_GREEN=FALSE.
- O executor histórico contém ações Git específicas da P5. Preservar seus bytes para inspeção. A nova branch de arquivo não é o ambiente de execução histórico.
- A saída de terminal foi fornecida pelo operador. Não há atestado independente do host. As versões de referência R4 e R5 foram consultadas separadamente. Sua presença no checkout é verificada à parte. Operação remota fora do escopo.

## Parecer por limite de confiança

| Limite | Evidência observada no código | Consequência |
|---|---|---|
| Provedor | P6, funções provider e lab. O laboratório privado usa a identificação da execução em atributos do item. A exclusão e o encerramento precedem o recibo. | Prova do ciclo sintético. Não demonstra custódia operacional, persistência ou autorização de conta. |
| Coordenação | P6, integration e proof. O processo pai gera o identificador e confere respostas exatas em sequência. | A correlação depende do pai. O identificador não constitui uma concessão nem assinatura externa. |
| Broker | P6, JS e broker. O pedido e a concessão usam um resumo derivado do identificador. O worker P3, zenodo-credential-worker-offline.js, função handle, cria sua própria fixture e chama o broker P2. | A recusa de vínculo incorreto foi observada. Não há prova de uma operação mediada pelo provedor. Preservar a separação dos dados. |
| Transporte | R4, zenodo-wire-adapter.js e R5, contrato BH-RPP-R5-HOST-READ-ONLY-CONTRACT-v0.1.md. O material de referência trata validação offline e pré-autorização. | Não há recibo de conta, transporte autenticado ou operação real no Sandbox. |
| Governança | BH-SEP v2.6, regras 19 a 25. Os hashes locais da P6 cobrem arquivos específicos. | A execução sintética não comprova o carregamento de um perfil operacional protegido. Preservar versões protegidas vigentes. |

## Contrato finito proposto • BH-RPP-LINUX-READ-01

**Objeto** — Qualificar exclusivamente uma leitura mediada no Zenodo Sandbox em Linux, limitada à consulta de um depósito de teste previamente indicado pelo titular. Esta delimitação é uma proposta. Nenhuma ação autenticada foi autorizada. Produção, publicação, reserva de DOI, alteração de depósitos, distribuição multiplataforma e GREEN global permanecem fora deste contrato.

| Critério obrigatório | Evidência de aceite | Estado atual |
|---|---|---|
| C1 • Base | SHA local da consolidação, pai P5 exato, somente os dois arquivos previstos, conteúdos e árvore limpa verificados. | Pendente do recibo P7_LOCAL_VERIFIED |
| C2 • Mediação | Uma evidência integrada da decisão do hospedeiro vinculada à operação e à sessão, com recusa de vínculo divergente, sem revelar conteúdo protegido. | Não demonstrado pela P6 |
| C3 • Perfil e autoridade | Identidade verificável da versão candidata e do perfil protegido, política de saída, titular, operação e validade documentados. | Não comprovado |
| C4 • Revisão independente | Parecer de pessoa independente sobre a versão exata de C2 e C3, com decisão e eventuais ressalvas impeditivas resolvidas. | Pendente |
| C5 • Consentimento | Autorização específica e vigente para o ensaio de leitura, com conta, depósito de teste, limites e prazo definidos pelo titular. | Ausente |
| C6 • Resultado operacional | Após C1–C5, recibo minimizado da única consulta autorizada, vínculo confirmado à conta e ao depósito, validação da resposta, ausência de escrita e encerramento verificado. | Não executado |

**Regra terminal** — C1–C6 aprovados permitem CLOSED_QUALIFIED exclusivamente para a leitura contratada. Qualquer lacuna mantém BLOCKED. Se o titular encerrar a missão sem o ensaio, registrar CLOSED_ABORTED por decisão explícita. Uma alteração relevante reabre somente os critérios afetados. Sem novas séries P2–P6 por rotina.

## Encaminhamento para revisão independente

O revisor deve confrontar os arquivos históricos com os recibos e identificar o que o provedor efetivamente atesta, quem decide a autorização e como o resultado é vinculado à versão examinada. Deve registrar identidade, relação com o desenvolvimento, data, SHA observado, evidência por critério, impedimentos e decisão. Não incluir segredos, dados de conta ou conteúdo do depósito. Este documento não substitui a manifestação do revisor.

## Registro de continuidade

- P6 permanece CLOSED_QUALIFIED no escopo de coordenação sintética.
- P7 contém consolidação local e análise. O recibo gerado pelo executor complementa C1 e fornece o SHA posterior sem autorreferência.
- Revisão independente e qualificação operacional permanecem BLOCKED. Próxima ação documental possível é obter a apreciação de um revisor independente sobre as lacunas identificadas. O aceite final C4 exige a versão candidata.
- Não enviar materiais a terceiros, alterar runtime, acessar chaveiro pessoal, autenticar, publicar ou efetuar push sob esta autorização.
