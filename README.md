# Cartões de revisão

Site simples para revisar no celular: questões de múltipla escolha e cartões de pergunta e resposta, com nota no final.

- `dados/cartoes.json`: os cartões que já vêm no site.
- **Modelo** copia o pedido pronto para a IA. **Colar** recebe a resposta, sem repetir o que já existe. **Copiar** leva tudo. **Limpar** apaga deste aparelho (os cartões do site podem voltar).
- O progresso e o que foi colado ficam só no aparelho de quem usa.
- Funciona sem internet depois da primeira abertura.

Formato (tudo é opcional, menos o texto de cada item):

```json
{"titulo":"Nome da matéria",
"mapas":[{"modulo":"Assunto","titulo":"Mapa","centro":"Ideia","ramos":[{"figura":"📌","nome":"Parte","itens":["a","b"]}]}],
"fluxogramas":[{"modulo":"Assunto","titulo":"Fluxo","passos":["Passo",{"pergunta":"Aconteceu?","sim":["Isto"],"nao":["Aquilo"]}]}],
"macetes":[{"modulo":"Assunto","titulo":"Macete","texto":"Frase"}],
"cartoes":[
  {"modulo":"Assunto","pergunta":"Enunciado","alternativas":["uma","duas","três"],"correta":"B","explicacao":"Por quê."},
  {"modulo":"Assunto","frente":"Pergunta curta","verso":"Resposta curta","macete":"Dica","svg":"<svg ...>"},
  {"modulo":"Assunto","lacuna":"Frase com a {{palavra}} escondida."}
]}
```

O gabarito foi conferido com a legislação, mas não é oficial.
