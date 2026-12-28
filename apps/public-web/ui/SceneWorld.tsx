import type { CSSProperties } from 'react';
import { BOARD_SIZES, PHONE, boardSrcSet, phoneBoard, sceneFile, type LandingLang, type SceneData, type ScenePiece, type Shot } from './trackerScenes';

const cameraStyle = ({ wide, phone }: Shot) => ({
  '--x': wide.x, '--y': wide.y, '--z': wide.zoom, '--at': wide.at ?? 0.5,
  '--px': phone.x, '--py': phone.y, '--pz': phone.zoom,
}) as CSSProperties;

type Props = {
  data: SceneData;
  lang: LandingLang;
  /** The stop the camera looks at; without it the whole table is shown. */
  stop?: string;
  alt?: string;
  /** The first picture of the page. */
  first?: boolean;
  /** The camera does not leave this shot, or not yet: the page holds only what it shows. */
  still?: boolean;
  overlay?: boolean;
  sizes?: string;
};

/** A table of the game with the overlay on it, seen through a camera. The parent is the frame (`container-type: size`). */
export function SceneWorld({ data, lang, stop, alt = '', first = false, still = false, overlay = true, sizes = BOARD_SIZES }: Props) {
  const shot = data.stops.find(item => item.id === stop)?.shot ?? data.rest;
  const seen = (piece: ScenePiece) => piece.board === shot.board && (!piece.onlyAt || piece.onlyAt === stop) && (!piece.notAt || piece.notAt !== stop);
  return (
    <div className="ts-world" style={cameraStyle(shot)} data-overlay={overlay ? 'on' : 'off'}>
      {/* The first table never leaves: the next one fades in over it, so a slow picture shows no hole. */}
      {data.boards.map(board => (!still || board === shot.board) && (
        <picture key={board} className="ts-board" data-board={board} data-shown={board === data.rest.board || board === shot.board}>
          {first && still && <source media={PHONE} type="image/avif" srcSet={phoneBoard(board, lang)} />}
          <source type="image/avif" srcSet={boardSrcSet(board, lang, 'avif')} sizes={sizes} />
          <img
            src={sceneFile(`${board}-${lang}-1920.webp`)}
            srcSet={boardSrcSet(board, lang, 'webp')}
            sizes={sizes}
            width={1920}
            height={1080}
            alt={board === data.rest.board ? alt : ''}
            loading={first && board === data.rest.board ? 'eager' : 'lazy'}
            fetchPriority={first && board === data.rest.board ? 'high' : undefined}
            // The sharp file replaces the small one in this picture: decoded apart from the paint, it would leave the table black for a moment.
            decoding={first && board === data.rest.board ? 'sync' : 'async'}
          />
        </picture>
      ))}
      {data.pieces.map((piece, index) => (!still || seen(piece)) && (
        <img
          key={piece.id}
          className="ts-piece"
          data-piece={piece.id}
          data-enter={piece.enter}
          data-shown={seen(piece)}
          style={{ left: `${piece.x}%`, top: `${piece.y}%`, width: `${piece.w}%`, '--i': index } as CSSProperties}
          src={piece.src}
          width={piece.width}
          height={piece.height}
          alt=""
          loading={first && piece.board === data.rest.board ? undefined : 'lazy'}
          fetchPriority="low"
          decoding="async"
        />
      ))}
    </div>
  );
}
