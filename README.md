# SocialShelf

Monorepo do SocialShelf — plataforma de criação, agendamento e publicação de conteúdo em redes
sociais com apoio de IA. Ver `CLAUDE.md` para o sistema de governança do projeto (ARGUS/XDRS) e
`.xdrs/` para as decisões arquiteturais, de negócio e de engenharia já tomadas.

## Regras de arquivos deste projeto (siga sempre)

1. A fonte oficial do código é o repositório git no GitHub (`talessc74`). Todo trabalho termina
   em commit e push para o GitHub. Nada fica só em pasta solta.
2. No Mac do usuário, o clone do git é a pasta de trabalho. Edite e faça commit dentro dele,
   nunca na cópia do iCloud.
3. A cópia no iCloud fica em: `iCloud Drive > Empresa Rádio Kactus > Projetos > <nome do app> >
   Código`. Ela é atualizada sozinha por um gancho de git no Mac a cada commit ou `git pull`.
   Não edite essa pasta à mão.
4. Se a sessão roda na nuvem, ela não alcança o iCloud do usuário: faça commit e push, e avise o
   usuário para dar `git pull` no clone do Mac — é isso que atualiza a cópia do iCloud.
5. Se a sessão roda no Mac do usuário e o trabalho aconteceu fora do clone (Swift Playgrounds,
   Downloads, Desktop), leve as mudanças para o clone, faça commit e push.
6. Nunca apague nada. O que sai de circulação vai para uma pasta `_arquivo` no mesmo lugar.
7. Repositório com "SwiftUI" no nome é o app; sem esse sufixo pode ser o site (como este,
   `socialshelf`).
8. Ao terminar, reporte em uma linha: qual foi o commit, se foi para o GitHub, e se o iCloud já
   foi atualizado (ou que o usuário precisa dar `git pull` no Mac para isso acontecer).

Detalhes e contexto completo: [`_local-edr-policy-058`](.xdrs/_local/edrs/devops/058-regras-de-arquivos-e-sincronizacao-mac-icloud.md).

> Esta regra vive no escopo `_local` deste repositório — por definição do próprio sistema XDRS,
> ela não se propaga sozinha para outros repositórios do usuário (ex. o app SwiftUI citado no
> item 7). Para valer lá também, precisa ser registrada de novo naquele repositório.
