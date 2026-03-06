
import React, { useRef, useState, useEffect } from 'react';

interface DragScrollContainerProps {
  children: React.ReactNode;
  className?: string;
}

export const DragScrollContainer: React.FC<DragScrollContainerProps> = ({ children, className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startY, setStartY] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);

  // Mouse Down (Início do arrasto)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - containerRef.current.offsetLeft);
    setStartY(e.pageY - containerRef.current.offsetTop);
    setScrollLeft(containerRef.current.scrollLeft);
    setScrollTop(containerRef.current.scrollTop);
  };

  // Mouse Up/Leave (Fim do arrasto)
  const stopDragging = () => {
    setIsDragging(false);
  };

  // Mouse Move (Arrastando)
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !containerRef.current) return;
    e.preventDefault();
    const x = e.pageX - containerRef.current.offsetLeft;
    const y = e.pageY - containerRef.current.offsetTop;
    
    // Multiplicador de velocidade (opcional, 1 = normal)
    const walkX = (x - startX) * 1.5; 
    const walkY = (y - startY) * 1.5;
    
    containerRef.current.scrollLeft = scrollLeft - walkX;
    containerRef.current.scrollTop = scrollTop - walkY;
  };

  // Touch Events (Nativo do navegador já suporta drag se houver overflow, 
  // mas aqui garantimos a experiência fluida mesmo sem barras de rolagem)
  
  return (
    <div
      ref={containerRef}
      className={`overflow-auto no-scrollbar ${isDragging ? 'cursor-grabbing' : 'cursor-grab'} ${className}`}
      onMouseDown={handleMouseDown}
      onMouseLeave={stopDragging}
      onMouseUp={stopDragging}
      onMouseMove={handleMouseMove}
      // Touch events nativos funcionam bem com overflow: auto, 
      // mas garantimos que o container ocupe espaço e permita scroll
      style={{ touchAction: 'pan-x pan-y' }} 
    >
      {children}
    </div>
  );
};
