# Relógio e clima

Defina `OBG_KD_WEATHER_LOCATION` no **State**. Informe, nessa ordem, nome
curto da cidade, latitude, longitude e fuso IANA. Use ponto decimal.

```dotenv
OBG_KD_WEATHER_ENABLED=true
OBG_KD_WEATHER_LOCATION="Recife,-8.05,-34.90,America/Recife"
```

No console da Azion, cole o valor sem aspas. O nome é apenas o rótulo:
as coordenadas determinam a previsão. Latitude vai de −90 a 90, longitude
de −180 a 180 e o nome aceita até 36 caracteres sem vírgulas. Sem valor,
o padrão é `São Paulo,-23.55,-46.63,America/Sao_Paulo`.
O fuso informado afeta a previsão, não altera o relógio geral nem a agenda.

O alarme consulta o Open-Meteo a cada dez minutos para condições atuais
e os próximos três dias. A mudança aparece após a próxima atualização válida.
Em falha, o último resultado permanece marcado como desatualizado.
`OBG_KD_WEATHER_ENABLED=false` interrompe as consultas. Para remover o slide
inteiro, [desabilite `weather`](CONFIGURACAO.md). A demonstração usa dados fictícios.
