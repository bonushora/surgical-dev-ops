# RPP-07 • Referência FP16 e revisão técnica

O módulo fp16-doi-pair-model.js reproduz a estrutura observada em dezembro de 2026 em uma obra com uma versão, um DOI conceitual e um autor. Os dados de teste usam identificadores sintéticos. O identificador público do cliente DataCite foi observado em source-client-id no ORCID. O escopo é o laboratório offline. O fluxo de publicação e os validadores históricos permanecem inalterados.

## Critérios

- Cada registro DataCite deve corresponder ao DOI, à URL sintética e ao ORCID do autor esperado, com estado findable.
- A versão aponta para o conceito por IsVersionOf. O conceito aponta para a versão por HasVersion. A direção vem da DataCite. No ORCID observado, cada resumo tem seu próprio self e aponta para o outro DOI com version-of.
- Os dois resumos devem estar juntos no mesmo grupo e identificar o cliente DataCite pelo nome, caminho, host e URI. Esses campos descrevem a fonte declarada. Não autenticam o transporte, o consentimento ou a conta.
- Ausência de registro ou atraso de indexação permanece PENDING. Contradição explícita detectada bloqueia. MATCH_IN_MODEL nunca permite publicar nem criar outro DOI.
- Obras com várias versões, outros formatos de agrupamento e integração operacional ficam fora deste caso.

## Missão para o Claude Code

Faça uma revisão técnica somente de leitura do módulo, de platform-response-model.js, do teste zenodo-fp16-pair e do workflow bh-rpp-profile-lab. Compare com RPP-07 em protocols/profiles/bh-rpp/v1.1/BH-RPP.md. Verifique cada direção dos vínculos, a proveniência declarada, o tratamento de pendências e o alcance das conclusões. Confira se o workflow inclui esses testes e preserva os anteriores. Relate achados por gravidade, arquivo e linha, evidência e recomendação. Declare limitações e itens sem evidência. Trabalhe offline, sem editar, publicar, usar credenciais ou acessar serviços externos. Não assine o parecer humano C4 nem conceda autorização operacional.
