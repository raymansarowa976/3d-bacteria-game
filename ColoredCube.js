// Vertex shader program
var VSHADER_SOURCE = `
  attribute vec4 a_Position;
  attribute vec4 a_Color;
  uniform mat4 u_ModelMatrix;
  uniform mat4 u_ViewMatrix;
  uniform mat4 u_ProjMatrix;
  varying vec4 v_Color;
  void main() {
    gl_Position = u_ProjMatrix * u_ViewMatrix * u_ModelMatrix * a_Position;
    v_Color = a_Color;
  }`;

// Fragment shader program
var FSHADER_SOURCE = `
  precision mediump float;
  varying vec4 v_Color;
  void main() {
    gl_FragColor = v_Color;
  }`;

var projMatrix;
var u_ModelMatrix;
var u_ViewMatrix;
var u_ProjMatrix;
var n;
var rotationX = 0;
var rotationY = 0;
var lastX = -1;
var lastY = -1;
var dragging = false;

var bacteria = [];
var maxBacteria = 10;
var gameInProgress = false;
var gameScore = 0;
var gameStartTime;
var growthSpeed = 0.0008; 
var winThreshold = Math.PI/3; 
var readyToRemoveBacteria = false;
var readyBacteriaIndex = -1;
var gameOverMessage = "";
var thresholdReachedCount = 0; // Track bacteria that have reached threshold

var bacteriaPickColors = [];

var sphereVertices = [];
var sphereColors = [];
var sphereIndices = [];

var sphereVertexBuffer;
var sphereColorBuffer;
var sphereIndexBuffer;
var a_Position;
var a_Color;

var bacteriaVertices = [];
var bacteriaColors = [];
var bacteriaIndices = [];

var bacteriaVertexBuffer;
var bacteriaColorBuffer;
var bacteriaIndexBuffer;

var pickingMode = false;

function main() {
  canvas = document.getElementById('webgl');

  gl = getWebGLContext(canvas, {preserveDrawingBuffer: true});
  if (!gl) {
    console.log('Failed to get the rendering context for WebGL');
    return;
  }

  if (!initShaders(gl, VSHADER_SOURCE, FSHADER_SOURCE)) {
    console.log('Failed to initialize shaders.');
    return;
  }

  initSphereData();
  
  if (!initBuffers()) {
    console.log('Failed to set the vertex information');
    return;
  }

  gl.clearColor(0.1, 0.1, 0.2, 1.0);
  gl.enable(gl.DEPTH_TEST);

  u_ModelMatrix = gl.getUniformLocation(gl.program, 'u_ModelMatrix');
  u_ViewMatrix = gl.getUniformLocation(gl.program, 'u_ViewMatrix');
  u_ProjMatrix = gl.getUniformLocation(gl.program, 'u_ProjMatrix');
  
  if (!u_ModelMatrix || !u_ViewMatrix || !u_ProjMatrix) {
    console.log('Failed to get the storage location of u_ModelMatrix, u_ViewMatrix, and/or u_ProjMatrix');
    return;
  }

  viewMatrix = new Matrix4();
  projMatrix = new Matrix4();
  modelMatrix = new Matrix4();
  
  projMatrix.setPerspective(30, canvas.width/canvas.height, 1, 100);
  viewMatrix.lookAt(0, 0, 7, 0, 0, 0, 0, 1, 0);
  
  canvas.onmousedown = onMouseDown;
  canvas.onmouseup = onMouseUp;
  canvas.onmousemove = onMouseMove;
  document.addEventListener('keydown', onKeyDown);

  initBacteriaBuffers();

  updateGameStatus("Press 'R' to start the game!");
  
  tick();
}

function initSphereData() {
  var radius = 1.5;
  
  var latitudeBands = 30;
  var longitudeBands = 30;
  
  var vertices = [];
  var normals = [];
  
  for (var latNumber = 0; latNumber <= latitudeBands; latNumber++) {
    var phi = latNumber * Math.PI / latitudeBands;
    var sinPhi = Math.sin(phi);
    var cosPhi = Math.cos(phi);
    
    for (var longNumber = 0; longNumber <= longitudeBands; longNumber++) {
      var theta = longNumber * 2 * Math.PI / longitudeBands;
      var sinTheta = Math.sin(theta);
      var cosTheta = Math.cos(theta);
      
      var x = radius * sinPhi * cosTheta;
      var y = radius * sinPhi * sinTheta;
      var z = radius * cosPhi;
      
      vertices.push(x, y, z);
      normals.push(sinPhi * cosTheta, sinPhi * sinTheta, cosPhi);
    }
  }
  
  for (var latNumber = 0; latNumber < latitudeBands; latNumber++) {
    for (var longNumber = 0; longNumber < longitudeBands; longNumber++) {
      var first = (latNumber * (longitudeBands + 1)) + longNumber;
      var second = first + longitudeBands + 1;
      
      sphereIndices.push(first);
      sphereIndices.push(second);
      sphereIndices.push(first + 1);
      
      sphereIndices.push(second);
      sphereIndices.push(second + 1);
      sphereIndices.push(first + 1);
    }
  }
  
  for (var i = 0; i < vertices.length / 3; i++) {
    sphereColors.push(0.8, 0.8, 0.8, 1.0);
  }
  
  var dotsPerRow = 18;
  var numRows = 10;
  var dotSize = 0.05 * (radius / 2.0);
    
  for (var row = 1; row < numRows; row++) {
    var phi = row * Math.PI / numRows;
    var rowRadius = radius * Math.sin(phi);
    var z = radius * Math.cos(phi);
    var dotsInThisRow = Math.floor(dotsPerRow * Math.sin(phi));
    
    for (var i = 0; i < dotsInThisRow; i++) {
      var theta = i * 2 * Math.PI / dotsInThisRow;
      var x = rowRadius * Math.cos(theta);
      var y = rowRadius * Math.sin(theta);
      
      var vertexBase = vertices.length / 3;
      var dotCenter = [x, y, z];
      var normal = [x / radius, y / radius, z / radius];
      
      var perpX, perpY, perpZ;
      if (Math.abs(normal[0]) < 0.5) {
        perpX = 0;
        perpY = normal[2];
        perpZ = -normal[1];
      } else {
        perpX = normal[2];
        perpY = 0;
        perpZ = -normal[0];
      }
      
      var perpLength = Math.sqrt(perpX*perpX + perpY*perpY + perpZ*perpZ);
      perpX /= perpLength;
      perpY /= perpLength;
      perpZ /= perpLength;
      
      var perpX2 = normal[1] * perpZ - normal[2] * perpY;
      var perpY2 = normal[2] * perpX - normal[0] * perpZ;
      var perpZ2 = normal[0] * perpY - normal[1] * perpX;
      
      var q1x = dotCenter[0] + dotSize * (perpX - perpX2);
      var q1y = dotCenter[1] + dotSize * (perpY - perpY2);
      var q1z = dotCenter[2] + dotSize * (perpZ - perpZ2);
      
      var q2x = dotCenter[0] + dotSize * (perpX + perpX2);
      var q2y = dotCenter[1] + dotSize * (perpY + perpY2);
      var q2z = dotCenter[2] + dotSize * (perpZ + perpZ2);
      
      var q3x = dotCenter[0] + dotSize * (-perpX + perpX2);
      var q3y = dotCenter[1] + dotSize * (-perpY + perpY2);
      var q3z = dotCenter[2] + dotSize * (-perpZ + perpZ2);
      
      var q4x = dotCenter[0] + dotSize * (-perpX - perpX2);
      var q4y = dotCenter[1] + dotSize * (-perpY - perpY2);
      var q4z = dotCenter[2] + dotSize * (-perpZ - perpZ2);
      
      vertices.push(q1x, q1y, q1z);
      vertices.push(q2x, q2y, q2z);
      vertices.push(q3x, q3y, q3z);
      vertices.push(q4x, q4y, q4z);
     
      for (var j = 0; j < 4; j++) {
        sphereColors.push(1.0, 1.0, 1.0, 1.0);
      }
      
      sphereIndices.push(vertexBase, vertexBase+1, vertexBase+2);
      sphereIndices.push(vertexBase, vertexBase+2, vertexBase+3);
    }
  }
  
  sphereVertices = vertices;
  
  n = sphereIndices.length;
}

function initBuffers() {
  sphereVertexBuffer = gl.createBuffer();
  if (!sphereVertexBuffer) {
    console.log('Failed to create the vertex buffer object');
    return false;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, sphereVertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sphereVertices), gl.STATIC_DRAW);
  
  a_Position = gl.getAttribLocation(gl.program, 'a_Position');
  if (a_Position < 0) {
    console.log('Failed to get the storage location of a_Position');
    return false;
  }
  gl.vertexAttribPointer(a_Position, 3, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(a_Position);
  
  sphereColorBuffer = gl.createBuffer();
  if (!sphereColorBuffer) {
    console.log('Failed to create the color buffer object');
    return false;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, sphereColorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sphereColors), gl.STATIC_DRAW);
  
  a_Color = gl.getAttribLocation(gl.program, 'a_Color');
  if (a_Color < 0) {
    console.log('Failed to get the storage location of a_Color');
    return false;
  }
  gl.vertexAttribPointer(a_Color, 4, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(a_Color);
  
  sphereIndexBuffer = gl.createBuffer();
  if (!sphereIndexBuffer) {
    console.log('Failed to create the index buffer object');
    return false;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(sphereIndices), gl.STATIC_DRAW);
  
  return true;
}

function initBacteriaBuffers() {
  bacteriaVertexBuffer = gl.createBuffer();
  bacteriaColorBuffer = gl.createBuffer();
  bacteriaIndexBuffer = gl.createBuffer();
}

function getPickColor(index) {
  var r = ((index + 1) & 0xFF) / 255.0;
  var g = (((index + 1) >> 8) & 0xFF) / 255.0;
  var b = (((index + 1) >> 16) & 0xFF) / 255.0;
  return [r, g, b, 1.0];
}

function createBacterium(phi, theta, size, color, pickColor) {
  var radius = 1.51; 
  var segments = 20;
  var bacteriumVertices = [];
  var bacteriumColors = [];
  var bacteriumIndices = [];
  var indexOffset = 0;
  
  var centerX = radius * Math.sin(phi) * Math.cos(theta);
  var centerY = radius * Math.sin(phi) * Math.sin(theta);
  var centerZ = radius * Math.cos(phi);
  
  var normal = [
    centerX / radius,
    centerY / radius,
    centerZ / radius
  ];
  
  var perpX, perpY, perpZ;
  if (Math.abs(normal[0]) < 0.5) {
    perpX = 0;
    perpY = normal[2];
    perpZ = -normal[1];
  } else {
    perpX = normal[2];
    perpY = 0;
    perpZ = -normal[0];
  }
  
  var perpLength = Math.sqrt(perpX*perpX + perpY*perpY + perpZ*perpZ);
  perpX /= perpLength;
  perpY /= perpLength;
  perpZ /= perpLength;
  
  var perpX2 = normal[1] * perpZ - normal[2] * perpY;
  var perpY2 = normal[2] * perpX - normal[0] * perpZ;
  var perpZ2 = normal[0] * perpY - normal[1] * perpX;
  
  bacteriumVertices.push(centerX, centerY, centerZ);
  bacteriumColors.push(color[0], color[1], color[2], color[3]);
  
  for (var i = 0; i <= segments; i++) {
    var angle = i * 2 * Math.PI / segments;
    var cAngle = Math.cos(angle);
    var sAngle = Math.sin(angle);
    
    var vx = centerX + size * (cAngle * perpX + sAngle * perpX2);
    var vy = centerY + size * (cAngle * perpY + sAngle * perpY2);
    var vz = centerZ + size * (cAngle * perpZ + sAngle * perpZ2);
    
    bacteriumVertices.push(vx, vy, vz);
    bacteriumColors.push(color[0], color[1], color[2], color[3]);
    
    if (i < segments) {
      bacteriumIndices.push(indexOffset, indexOffset+i+1, indexOffset+i+2);
    }
  }
  
  return {
    vertices: bacteriumVertices,
    colors: bacteriumColors,
    indices: bacteriumIndices,
    phi: phi,
    theta: theta,
    size: size,
    color: color,
    pickColor: pickColor,
    birthTime: Date.now(),
    hasReachedThreshold: false 
  };
}

function generateRandomColor() {
  var hue = Math.random() * 360;

  var h = hue / 60;
  var s = 0.8; 
  var v = 0.9; 
  
  var i = Math.floor(h);
  var f = h - i;
  var p = v * (1 - s);
  var q = v * (1 - s * f);
  var t = v * (1 - s * (1 - f));
  
  var r, g, b;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  
  return [r, g, b, 1.0];
}

function startGame() {
  bacteria = [];
  bacteriaPickColors = [];
  gameInProgress = true;
  gameScore = 0;
  gameStartTime = Date.now();
  gameOverMessage = "";
  thresholdReachedCount = 0; 
  
  for (let i = 0; i < 3; i++) {
    spawnNewBacterium();
  }
  
  updateGameStatus("Game started! Click on bacteria to destroy them.");
  updateScoreDisplay();
}

function spawnNewBacterium() {
  if (!gameInProgress || bacteria.length >= maxBacteria) return;
  
  var phi = Math.random() * Math.PI;  
  var theta = Math.random() * 2 * Math.PI;  
  
  var size = 0.1;
  
  var color = generateRandomColor();
  var pickColor = getPickColor(bacteria.length);
  
  var bacterium = createBacterium(phi, theta, size, color, pickColor);
  bacteria.push(bacterium);
  bacteriaPickColors.push(pickColor);
  
  updateBacteriaBuffers();
  
  if (gameInProgress && bacteria.length < maxBacteria) {
    var spawnTime = 2000 + Math.random() * 5000; 
    setTimeout(spawnNewBacterium, spawnTime);
  }
}

function updateBacteria() {
  if (!gameInProgress) return;
 
  checkBacteriaCollisions();
  
  for (var i = 0; i < bacteria.length; i++) {
    var bacterium = bacteria[i];
   
    bacterium.size += growthSpeed;
    
    var updatedBacterium = createBacterium(bacterium.phi, bacterium.theta, bacterium.size, bacterium.color, bacterium.pickColor);
    bacteria[i] = updatedBacterium;
    bacteria[i].birthTime = bacterium.birthTime;
    bacteria[i].hasReachedThreshold = bacterium.hasReachedThreshold;
    
    if (bacterium.size >= winThreshold && !bacterium.hasReachedThreshold) {
      bacteria[i].hasReachedThreshold = true;
      thresholdReachedCount++;
      console.log("Bacterium reached threshold. Total count:", thresholdReachedCount);
      
      if (thresholdReachedCount >= 2) {
        endGame(false);
        return;
      }
    }
  }
  
  updateScoreDisplay();
  updateBacteriaBuffers();
}

function updateBacteriaBuffers() {
  bacteriaVertices = [];
  bacteriaColors = [];
  bacteriaIndices = [];
  
  var vertexOffset = 0;
  
  for (var i = 0; i < bacteria.length; i++) {
    var b = bacteria[i];
    
    for (var j = 0; j < b.vertices.length; j++) {
      bacteriaVertices.push(b.vertices[j]);
    }
    
    for (var j = 0; j < b.vertices.length / 3; j++) {
      if (pickingMode) {
        bacteriaColors.push(b.pickColor[0], b.pickColor[1], b.pickColor[2], b.pickColor[3]);
      } else {
        bacteriaColors.push(b.color[0], b.color[1], b.color[2], b.color[3]);
      }
    }
    
    for (var j = 0; j < b.indices.length; j++) {
      bacteriaIndices.push(b.indices[j] + vertexOffset);
    }
    
    vertexOffset += b.vertices.length / 3;
  }
  
  if (bacteriaVertices.length > 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, bacteriaVertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(bacteriaVertices), gl.STATIC_DRAW);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, bacteriaColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(bacteriaColors), gl.STATIC_DRAW);
    
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bacteriaIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bacteriaIndices), gl.STATIC_DRAW);
  }
}

function checkBacteriaCollisions() {
  for (var i = 0; i < bacteria.length; i++) {
    for (var j = i + 1; j < bacteria.length; j++) {
      var b1 = bacteria[i];
      var b2 = bacteria[j];
      
      var dotProduct = Math.sin(b1.phi) * Math.sin(b2.phi) * 
                      (Math.cos(b1.theta) * Math.cos(b2.theta) + 
                       Math.sin(b1.theta) * Math.sin(b2.theta)) +
                      Math.cos(b1.phi) * Math.cos(b2.phi);
      
      dotProduct = Math.min(1.0, Math.max(-1.0, dotProduct));
      
      var arcDistance = Math.acos(dotProduct);
      
      if (b1.size + b2.size >= arcDistance) {
        endGame(false);
        return;
      }
    }
  }
}

function endGame(playerWon) {
  gameInProgress = false;
  
  if (playerWon) {
    gameOverMessage = "You won! All bacteria destroyed. Score: " + gameScore;
  } else {
    gameOverMessage = "Game over! Bacteria have spread too much. Score: " + gameScore;
  }
  
  updateGameStatus(gameOverMessage);
  
  setTimeout(function() {
    updateGameStatus(gameOverMessage + " Press 'R' to restart.");
  }, 2000);
}

function removeBacterium(index) {
  console.log("Removing bacterium at index:", index);
  
  if (index >= 0 && index < bacteria.length) {
    var bacterium = bacteria[index];
    
    var sizeMultiplier = Math.floor(bacterium.size / 0.05);
    var scoreIncrease = 10 + sizeMultiplier;
    gameScore += scoreIncrease;
    
    console.log("Bacterium removed. Size:", bacterium.size, "Score increase:", scoreIncrease);
    
    if (bacterium.hasReachedThreshold) {
      thresholdReachedCount--;
    }
    
    bacteria.splice(index, 1);
    bacteriaPickColors.splice(index, 1);
    
    for (var i = 0; i < bacteria.length; i++) {
      var newPickColor = getPickColor(i);
      bacteria[i].pickColor = newPickColor;
      bacteriaPickColors[i] = newPickColor;
    }
    
    updateScoreDisplay();
    
    if (bacteria.length === 0 && gameInProgress) {
      console.log("All bacteria removed, ending game as win");
      endGame(true);
    }
    
    if (gameInProgress && bacteria.length < maxBacteria / 2) {
      setTimeout(spawnNewBacterium, 1000);
    }
  } else {
    console.log("Invalid bacterium index:", index);
  }
}

function onMouseDown(ev) {
  var x = ev.clientX;
  var y = ev.clientY;
  
  var rect = ev.target.getBoundingClientRect();
  if (rect.left <= x && x < rect.right && rect.top <= y && y < rect.bottom) {
    lastX = x;
    lastY = y;
    dragging = true;
    
    if (gameInProgress) {
      var pixelX = x - rect.left;
      var pixelY = canvas.height - (y - rect.top); 
      
      pickingMode = true;
      
      updateBacteriaBuffers();
      
      gl.clearColor(0.0, 0.0, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      render();
      
      var pixels = new Uint8Array(4);
      gl.readPixels(pixelX, pixelY, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      
      pickingMode = false;
      gl.clearColor(0.1, 0.1, 0.2, 1.0);
      
      var clickedIndex = pixels[0] + (pixels[1] << 8) + (pixels[2] << 16) - 1;
      
      console.log("Clicked at:", pixelX, pixelY);
      console.log("Read color:", pixels[0], pixels[1], pixels[2], pixels[3]);
      console.log("Calculated index:", clickedIndex);
      
      if (clickedIndex >= 0 && clickedIndex < bacteria.length) {
        removeBacterium(clickedIndex);
        dragging = false; 
      }
      
      updateBacteriaBuffers();
      
      render();
    }
  }
}

function onMouseUp(ev) {
  dragging = false;
}

function onMouseMove(ev) {
  var x = ev.clientX;
  var y = ev.clientY;
  
  if (dragging) {
    var factor = 100/canvas.height;
    var dx = factor * (x - lastX);
    var dy = factor * (y - lastY);
    
    rotationY += dx;
    rotationX += dy;
    
    lastX = x;
    lastY = y;
    
    render();
  }
}

function onKeyDown(ev) {
  if (ev.key === 'r' || ev.key === 'R') {
    if (!gameInProgress) {
      startGame();
    }
  }
  
  if (ev.key === ' ' && gameInProgress) {
    spawnNewBacterium();
  }
}

function updateGameStatus(message) {
  var statusElement = document.getElementById('gameStatus');
  if (statusElement) {
    statusElement.textContent = message;
  } else {
    statusElement = document.createElement('div');
    statusElement.id = 'gameStatus';
    statusElement.style.position = 'absolute';
    statusElement.style.top = '10px';
    statusElement.style.left = '10px';
    statusElement.style.color = 'white';
    statusElement.style.fontFamily = 'Arial, sans-serif';
    statusElement.style.fontSize = '16px';
    statusElement.style.padding = '5px';
    statusElement.style.background = 'rgba(0, 0, 0, 0.5)';
    statusElement.style.borderRadius = '5px';
    statusElement.textContent = message;
    
    document.body.appendChild(statusElement);
  }
}

function updateScoreDisplay() {
  var scoreElement = document.getElementById('gameScore');
  if (scoreElement) {
    scoreElement.textContent = 'Score: ' + gameScore;
  } else {
    scoreElement = document.createElement('div');
    scoreElement.id = 'gameScore';
    scoreElement.style.position = 'absolute';
    scoreElement.style.top = '40px';
    scoreElement.style.left = '10px';
    scoreElement.style.color = 'white';
    scoreElement.style.fontFamily = 'Arial, sans-serif';
    scoreElement.style.fontSize = '16px';
    scoreElement.style.padding = '5px';
    scoreElement.style.background = 'rgba(0, 0, 0, 0.5)';
    scoreElement.style.borderRadius = '5px';
    scoreElement.textContent = 'Score: ' + gameScore;
    
    document.body.appendChild(scoreElement);
  }
}

function tick() {
  updateBacteria();
  render();
  
  requestAnimationFrame(tick);
}

function render() {
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  
  modelMatrix.setIdentity();
  modelMatrix.rotate(rotationX, 1, 0, 0);
  modelMatrix.rotate(rotationY, 0, 1, 0);
  
  gl.uniformMatrix4fv(u_ModelMatrix, false, modelMatrix.elements);
  gl.uniformMatrix4fv(u_ViewMatrix, false, viewMatrix.elements);
  gl.uniformMatrix4fv(u_ProjMatrix, false, projMatrix.elements);

  if (!pickingMode) {
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereVertexBuffer);
    gl.vertexAttribPointer(a_Position, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(a_Position);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereColorBuffer);
    gl.vertexAttribPointer(a_Color, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(a_Color);
    
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
    gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0);
  }
  
  if (bacteriaVertices.length > 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, bacteriaVertexBuffer);
    gl.vertexAttribPointer(a_Position, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(a_Position);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, bacteriaColorBuffer);
    gl.vertexAttribPointer(a_Color, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(a_Color);
    
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bacteriaIndexBuffer);
    gl.drawElements(gl.TRIANGLES, bacteriaIndices.length, gl.UNSIGNED_SHORT, 0);
  }
}