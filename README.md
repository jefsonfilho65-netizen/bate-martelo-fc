# Bate Martelo FC

Jogo de leilão e futebol de várzea para 2 a 16 técnicos. O dinheiro é virtual, sem pagamentos. Um servidor mantém as salas e uma conexão WebSocket por navegador transporta as jogadas.

## Plano e pastas

1. Partida entre dois técnicos em `src/campo`. Física determinística, controles, companheiros, goleiro e bots.
2. Leilão em `src/leilao`. Fila, teto de compra, notas protegidas, posições e segunda oportunidade.
3. Campeonato em `src/campeonato`. Calendário, resultados, artilharia e classificação.
4. Salas e multiplayer em `src/servidor`. HTTP, QR, WebSocket, validação, relógio e reconexão.
5. Interface em `web`. HTML, CSS, JavaScript e Canvas. Importação, persistência e notas em `src/dados`. Testes em `tests`. A pasta `dist` contém o servidor e os testes já compilados.

## Instalação

Extraia o ZIP inteiro. Use **Node.js 24** com npm. A primeira instalação baixa dependências. A base inicial já acompanha o jogo.

No Windows, abra **Iniciar.cmd**. Se preferir usar o terminal, entre na pasta do projeto e execute

```sh
npm ci
npm run build
npm start
```

Abra http://localhost:3000 no computador. Para jogar pelo celular, use o endereço de rede que aparece no terminal, com o computador e o telefone na mesma rede Wi-Fi. Caso tenha várias interfaces, confira o IP da rede desejada. O convite usa o endereço aberto no navegador e tenta trocar localhost pelo IP privado detectado. Se o link não funcionar, abra a página pelo IP correto e gere o QR de novo. Mantenha o servidor aberto durante o jogo.

Para jogar pela internet, use um servidor Node persistente com HTTPS, suporte a upgrade WebSocket e armazenamento gravável. O projeto inclui Dockerfile. O comando abaixo usa um volume para o SQLite.

```sh
docker build -t bate-martelo .
docker run --rm -p 3000:3000 -v martelo:/data bate-martelo
```

Uma instância mantém as salas em memória. A base e as correções ficam no SQLite. Reiniciar o processo encerra as salas. Não distribua as conexões de uma sala entre processos separados. O proxy deve preservar Host e aceitar WebSocket. Em produção, configure HTTPS e limites de acesso no proxy. O filtro básico de nomes não substitui moderação.

## Como jogar

- Crie uma sala, escolha o escudo e envie o link. O anfitrião pode adicionar bots, alterar as regras e remover participantes. Mudar regras limpa as confirmações. O anfitrião confirma ao iniciar.
- O treino abre com um bot e aceita outros. Quem entrar depois do início assiste. A saída explícita transfere a liderança imediatamente. Na desconexão, há 12 s de tolerância a partir da detecção. A identificação de retorno fica no armazenamento local do navegador. A sala vazia expira em 30 min.
- O mercado sorteia uma seleção por posição conforme tamanho dos times e reservas. Em Só craques, seleciona os mais bem avaliados por posição antes de embaralhar. Um clube pode ter menos atletas que o total necessário.
- As ofertas são totais, mesmo ao usar atalhos. A primeira mensagem válida processada pelo servidor vence um empate. Nos últimos 3 s, cada lance válido repõe 3 s. Passar retira o técnico daquele lote. Se ninguém mais puder cobrir, a disputa termina. O dinheiro só é debitado do vencedor. Um atleta sem comprador volta uma vez enquanto existir vaga e saldo.
- Cada vaga titular aberta exige R$ 1 reservado. O modelo de compra considera a formação inicial. Suplentes livres podem ocupar qualquer posição. Vagas titulares vazias recebem atletas de base nota 40. Na escalação, troque dois nomes, escolha capitão e postura. Mudar formação reorganiza o elenco. A braçadeira é visual. Um atleta deslocado tem seus atributos multiplicados por 0,8.
- Em campo você ataca para cima. O marcador amarelo identifica o atleta selecionado. Arraste o direcional e segure passe ou chute por até 750 ms. Solte para executar. Sem direção, o jogo escolhe um alvo. Botões de drible e desarme agem ao pressionar. Drible a menos de 55 unidades de um rival com nota efetiva de pelo menos 85 para uma arrancada de 11 passos em vez de 5.
- No computador, use setas ou WASD. J passa, K chuta, L dribla, espaço desarma e Q troca. A bola rebate nas linhas laterais e de fundo fora do gol. São 6.000 atualizações de 40 ms em dois tempos, incluindo reposições. Não há faltas, sorteio de gols ou pênaltis. O servidor calcula cada movimento. O navegador usa uma estimativa de meia viagem da mensagem para suavizar o desenho e o relógio, sem retroagir lances.
- O menu Jogos mostra a tabela. Espectadores e técnicos de folga podem alternar a partida. Jogadores desconectados recebem controle automático até o retorno.
- Todos contra todos, ida e volta apenas com dois participantes. Vitória vale 3, empate 1. Desempate por vitórias, saldo, gols, pontos entre empatados e menor gasto. Empate completo compartilha colocação. Melhor e pior compra usam (gols + 1) / preço, um critério simples que favorece atacantes. Gols contra contam no placar, sem crédito para a artilharia. Ao final, compartilhe o PNG e peça revanche ao anfitrião.

## Base, mídia e manutenção

A coleta de 28/12/2026 usou os endpoints públicos de futebol da ESPN. Exemplo de [lista de times](https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/teams?limit=100) e [elenco por temporada](https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/teams/819/roster?season=2026). A integração é feita no servidor, sem chave. Os endpoints podem mudar ou impor restrições. Os dados devem ser conferidos antes de exploração pública ou comercial.

A carga inicial tem 152 clubes e 5.015 IDs únicos, com 822 atletas do Brasil, 620 da Inglaterra, 666 da Espanha, 668 da Itália, 549 da Alemanha, 559 da França, 566 de Portugal e 565 da Holanda. O importador considera a temporada de início informada por cada liga e a anterior, incluindo clubes rebaixados na consulta anterior. Um registro sem posição reconhecida foi descartado. Repetições do mesmo ID na temporada usam o registro com mais minutos. Essa escolha pode reter o clube anterior numa transferência. A fonte não garante a inscrição atual de cada atleta. Idade e camisa ausentes aparecem com traço.

O arquivo elencos.json alimenta o SQLite no primeiro início. A sincronização consulta as oito ligas sequencialmente, verifica tamanho e presença dos elencos, preserva a base anterior em caso de falha e troca a referência apenas para novas salas. O servidor verifica a validade ao iniciar e de hora em hora. Para sincronizar manualmente com o servidor parado, rode `npm run sync` e inicie de novo. A sincronização precisa de internet. Para testar o jogo sem consultas externas, defina SYNC=off no ambiente.

| Variável | Função |
| --- | --- |
| PORT | Porta HTTP e WebSocket, padrão 3000 |
| DB_FILE | Arquivo SQLite, padrão martelo.sqlite |
| JANELAS | Períodos de atualização diária em UTC, padrão 01-01:03-31,06-01:09-15. São faixas configuráveis aproximadas, sem calendário oficial automático. Fora delas, atualização semanal |
| ADMIN_TOKEN | Segredo de administração escolhido pelo operador. Ausente, a API de edição fica fechada |
| SYNC | Use off para desligar a sincronização agendada |

Abra /admin, informe o token do ambiente, procure o nome e salve os seis atributos entre 1 e 99. O servidor recalcula a nota. As correções sobrevivem à sincronização. O painel só deve ser utilizado localmente ou em HTTPS.

Os escudos selecionáveis são desenhos próprios. A distribuição usa iniciais e não contém fotos ou marcas de terceiros. Para usar uma foto autorizada, salve o arquivo WebP em midia/ID.webp e registre em midia.json um objeto por ID com o campo autorizacao contendo a referência documental. Reinicie o servidor. Somente arquivos com referência e ID da base são servidos. Cabe ao operador conferir o escopo da licença e os créditos. Uma URL pública não comprova permissão. Consulte também o aviso sobre imagens na [documentação da API-Football](https://www.api-football.com/documentation-v3).

## Notas

As notas são estimativas de jogo. A ficha reúne estatísticas disponíveis das duas temporadas. Há registro anterior para 3.303 IDs. Nem todo registro tem aparições. Nesta coleta, o fornecedor não retornou minutos exatos. A aproximação usa 78 min por titular e 24 por entrada como suplente. Os valores são marcados como estimativa. Se a fonte fornecer minutos, o importador os prioriza. Estatísticas ausentes entram como zero.

Seja M a soma dos minutos e P(x) = 90 × total de x / max(90, M). As seis bases brutas seguem a ordem abaixo.

1. Velocidade = 62 + 6 P(faltas sofridas) + 5 P(chutes no alvo).
2. Passe = 62 + 55 P(assistências) + 3 P(faltas sofridas).
3. Ataque = 54 + 36 P(gols) + 10 P(chutes no alvo).
4. Defesa = 82 − 9 P(gols sofridos).
5. Físico = 58 + M / 240.
6. Goleiro = 47 + 39 × defesas / max(1, defesas + gols sofridos) + 2 P(defesas).

Esses indicadores indiretos não são medições físicas. O ajuste B soma 0, 3, 2, 2, 2, 1, 0 ou 0 na ordem das ligas acima e subtrai min(4, 0,32 × |idade − 26|). Sem idade, usa 26. As médias e os pesos são parâmetros de design.

| Posição | Médias por atributo | Pesos da nota geral |
| --- | --- | --- |
| G | 48,57,18,56,68,68 | 1,1,0,1,1,6 |
| D | 67,64,43,70,72,12 | 2,1,0,4,3,0 |
| M | 69,70,60,60,67,11 | 2,4,2,1,1,0 |
| F | 72,64,69,40,66,10 | 2,2,5,0,1,0 |

Para cada média A, o valor é A + (min(102, bruto) − 66 + B) × M / (M + 720) × K. K vale 0,35 se A for menor que 45 e 1 nos demais casos. Arredonde e limite a 1–99. A nota é a soma ponderada dividida por dez e arredondada. O multiplicador em campo é 0,4 + atributo efetivo / 100, dando 1,30 contra 1,00 para 90 e 60 no mesmo atributo. A física, a direção, a força e o momento da ação também entram no resultado.

## Validação

Execute `npm ci` e `npm test` para recompilar e rodar os testes. Eles usam a base inicial. Para reproduzir o teste de cobertura após mudanças locais, use outro DB_FILE vazio. O teste de rede abre um servidor local em uma porta temporária. Atrasos são injetados no envio das mensagens. O campeonato de bots acelera o relógio computando cada passo da física.

Foram verificados orçamento, lances concorrentes, prazo, reconexão, espectadores, 16 conexões, sala cheia, sucessão, formações, controle manual, determinismo, escala de atributos, tabelas e 120 partidas. Também houve testes no Chromium com viewport móvel. Faltam validação por 16 jogadores humanos em redes diferentes, teste prolongado de infraestrutura pública, conferência das licenças para publicação e acompanhamento real do agendador durante as janelas.
