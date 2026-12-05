# TMDB

Los estrenos de las películas y series que usted sigue, según
[The Movie Database (TMDB)](https://www.themoviedb.org), en el calendario de
Gladys, en el panel y en las escenas: estrenos en cines y en digital de las
películas en su país, próximos episodios de las series y, si lo desea, las
películas populares que llegan pronto a los cines.

This product uses the TMDB API but is not endorsed or certified by TMDB (este
producto utiliza la API de TMDB, pero TMDB no lo respalda ni lo certifica).
Esta integración no está afiliada a TMDB.

Desarrollada sin cuenta de TMDB: se prueba con las respuestas documentadas de
TMDB, no con el servicio real. Sus comentarios son bienvenidos.

## Lo que obtiene

- **Un calendario por usuario**, «Estrenos de cine y series», privado hasta
  que lo comparta. Abarca dos semanas atrás y un año adelante:
  - el **estreno en cines** y el **estreno digital** (VOD, streaming, con la
    plataforma cuando TMDB la nombra) de cada película seguida, en el país
    elegido por el administrador. Una película sin fecha en ese país muestra
    su fecha de estreno mundial;
  - cada **episodio** con fecha de las series seguidas (`S02E03 · título`,
    con la cadena o la plataforma);
  - opcionalmente, las **10 películas más populares** que llegan pronto a los
    cines de ese país.
- Cada evento dura todo el día (TMDB da días, no horas), con el resumen y un
  enlace a la página de TMDB.
- **Desencadenantes de escena**: un estreno hoy, un nuevo episodio anunciado.
- **Una acción de escena** para leer el próximo estreno y el número de
  estrenos de la semana.
- **Un widget del panel** con el número de la semana y los próximos
  estrenos.

## Configuración

### Administrador

1. Cree una cuenta gratuita en [themoviedb.org](https://www.themoviedb.org) y
   solicite una clave de API en **Ajustes → API** (uso personal).
2. En Gladys, abra la integración y pegue la **clave de API** o el **token de
   acceso de lectura** (el largo): ambos funcionan.
3. Ajuste el **país** de las fechas de estreno (dos letras: ES, MX, AR, FR,
   US…; FR por defecto) y el **idioma** de los títulos, resúmenes y textos de
   las escenas (francés por defecto).

El estado de la integración pasa a rojo cuando falta la clave o TMDB la
rechaza, con el motivo.

### Cada usuario

En **Mis calendarios**, active la integración y rellene:

- **Películas seguidas**: títulos, identificadores de TMDB (`#603`) o
  direcciones de TMDB (`https://www.themoviedb.org/movie/603-the-matrix`),
  separados por comas;
- **Series seguidas**: lo mismo, para series (`#1396`,
  `https://www.themoviedb.org/tv/1396`);
- **Añadir las películas populares por estrenar**, si las desea.

Un título toma el primer resultado de TMDB. La descripción de su calendario
indica cuál se eligió, enumera las otras películas o series con el mismo
título y lo que no se encontró: escriba el identificador para elegir. 25
películas y 25 series como máximo. **Comparta** el calendario para usarlo en
las escenas y en el panel: como las escenas de calendario de Gladys, solo ven
los calendarios compartidos.

## Acciones

- **Comprobar**: vuelve a leer TMDB ahora para todos los usuarios y cuenta
  los próximos estrenos. Se muestra en rojo cuando TMDB no se puede leer o
  rechaza la clave.
- **Buscar un título**: los mejores resultados de TMDB para un título,
  películas y series, con sus identificadores para pegar en una lista.

## Escenas

**Desencadenantes**

- **Estreno hoy**: a las 9:00, para cada película que se estrena hoy (en
  cines o en digital) y cada episodio que se emite hoy. Filtros: título, tipo
  (películas o series), origen (títulos seguidos o películas populares).
  Variables: título, tipo, estreno (`En cines`, `En digital (Netflix)`,
  `S02E03`), título del episodio, cadena, fecha, seguido por.
- **Nuevo episodio anunciado**: una serie seguida sin próximo episodio recibe
  uno (nueva temporada con fecha, regreso tras una pausa). Filtro: título.
  Variables: título, episodio, cadena, fecha, días restantes, seguido por.

El desencadenante del núcleo «un evento de calendario se acerca» también
funciona con estos calendarios.

**Acción**

- **Leer el próximo estreno**: de un título (o de su comienzo), de un tipo, o
  el más próximo de todos. Salidas: encontrado (1 o 0), título, tipo,
  estreno, episodio, fecha, días restantes (-1 sin fecha), estado y el número
  de estrenos de los próximos 7 días. Combínela con «Continuar solo si» para
  enviar un mensaje el viernes cuando haya novedades.

## Panel

El widget **Próximos estrenos** muestra el número de los próximos 7 días, los
próximos estrenos (7, 14 o 31 días) y la situación de cada título seguido
(próximo estreno, aún sin fecha, estrenado, finalizada). Ajustes: películas,
series o ambas, el periodo e interruptores para ocultar el número, los
estados o las películas populares. Toque un estreno para leer su resumen y
abrir su página de TMDB.

## Límites

- TMDB no tiene cuota diaria, pero sí un límite de frecuencia (unas 50
  llamadas por segundo): la integración espacia sus llamadas y vuelve a leer
  cada título cada 6 horas, una llamada por película y dos por serie. Las
  condiciones de uso de TMDB se aplican a su clave.
- TMDB da días de estreno, no horas: todo dura el día entero, y el
  desencadenante «Estreno hoy» se activa a las 9:00.
- La comunidad de TMDB rellena las fechas de estreno: una fecha puede faltar
  o cambiar. Una película sin fecha en su país muestra su fecha mundial.
- Solo se lee la próxima temporada de una serie: una serie con fecha a un año
  vista muestra su primer episodio, el resto llega cuando TMDB lo fecha.
- 500 estrenos por calendario como máximo.
- El desencadenante de las 9:00 se recuerda solo en memoria: un reinicio de
  la integración entre las 9:00 y las 9:05 puede enviar dos veces los
  estrenos del día.

## Solución de problemas

- **Estado rojo «Sin clave de TMDB»**: pegue la clave en la configuración.
- **Estado rojo «TMDB rechaza la clave»**: compruébela en los ajustes de
  TMDB; los eventos existentes se mantienen hasta que la clave vuelva a
  funcionar.
- **Un título no es el correcto**: ejecute **Buscar un título** y ponga su
  identificador (`#…`) en su lista.
- **Nada en las escenas ni en el panel**: comparta su calendario en **Mis
  calendarios**.
- **Registros**: `LOG_LEVEL=debug` muestra cada lectura; la clave nunca
  aparece.

## Créditos

Datos: [The Movie Database (TMDB)](https://www.themoviedb.org).

<img src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="120">

This product uses the TMDB API but is not endorsed or certified by TMDB.
